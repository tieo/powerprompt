// The player inside the frame: owns the clock, the position and every move between steps and scenes.
//
// Every frame is a function of (scene, step, t): the scene is mounted fresh, each earlier step runs to its full
// duration (its `after:`, or the settle time) and the next step starts, then the clock runs to t. A live next() takes
// the same path from wherever the current step is, so a still at (scene, step, t) is the frame the live run showed at
// t after reaching that step by next(). Previous, jump and a live move into the next scene land on the same frames
// once their crossfade has ended.
import type { Document, Scene } from '@powerprompt/syntax';
import alertIcon from 'lucide-static/icons/triangle-alert.svg';
import { duration, entryTime, isForward, makePlan, move, type Move, type Plan, type Pos } from '../core/plan.js';
import { random } from '../core/rand.js';
import { VirtualTime } from '../core/vtime.js';
import type {
  Cause,
  DrawingCheck,
  Measurement,
  WordBox,
  FaultEvent,
  Inspection,
  PlayerOptions,
  Position,
  SceneResult,
  StateEvent,
  TransitionMode,
  WarningEvent,
} from '../types.js';
import { Clocked } from './anim.js';
import { inkMask, readBack } from './geometry.js';
import { carriedWithin, Mount, wordIds } from './scene.js';
import { domToJpeg } from 'modern-screenshot';

type Options = Omit<PlayerOptions, 'keys'>;

export interface Real {
  now(): number;
  raf(cb: FrameRequestCallback): number;
  setTimeout(fn: () => void, ms: number): number;
}

export interface Sink {
  state(e: StateEvent): void;
  fault(e: FaultEvent): void;
  warning(e: WarningEvent): void;
}

const BASE_CSS = `
html,body{margin:0;height:100%;overflow:hidden;background:#000}
.pp-viewport{position:absolute;left:50%;top:50%;transform-origin:0 0}
.pp-stage{position:absolute;left:0;top:0;overflow:hidden;background:#0d0f14;color:#e8eaf0;
  font-family:system-ui,"DejaVu Sans",sans-serif}
.pp-bare{background:#f4f1ea;color:#111;display:flex;flex-direction:column;justify-content:center;gap:28px;
  box-sizing:border-box;padding:0 120px;font-size:46px;line-height:1.25}
.pp-bare>[data-pp]{display:block}
.pp-line{display:block}
.pp-w{display:inline-block;white-space:nowrap}
.pp-ch{display:inline-block}
[data-pp-kind="code"] .pp-line{white-space:pre}
[data-pp-kind="table"]{display:grid;grid-template-columns:repeat(var(--cols),auto)}
.pp-fault{position:absolute;right:12px;top:12px;z-index:2147483647;display:flex;align-items:center;justify-content:center;
  width:36px;height:36px;border-radius:50%;background:#2a1a00;color:#ffb020;box-shadow:0 0 0 2px #ffb020}
.pp-fault svg{width:20px;height:20px}
.pp-fault[hidden]{display:none}
:root[data-pp-move]::view-transition-group(*),:root[data-pp-move]::view-transition-old(*),
:root[data-pp-move]::view-transition-new(*){animation-duration:var(--pp-move-ms);animation-timing-function:cubic-bezier(.2,.7,.2,1)}
`;

const FRAME_MS = 1000 / 60;

type Box = { x: number; y: number; w: number; h: number };
/** The overlap of two boxes, or null. */
function cross(a: Box, b: Box): Box | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x;
  const h = Math.min(a.y + a.h, b.y + b.h) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}
const FRAME_HORIZON_MS = 500;
const MAX_FRAMES = 36000;

const NEXT_KEYS = new Set(['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter']);
const PREV_KEYS = new Set(['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace']);

/** A view-transition-name for an element id: ids may hold `/`, names may not. */
function vtName(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) | 0;
  return `pp-${id.replace(/[^a-zA-Z0-9_-]/g, '_')}-${(h >>> 0).toString(36)}`;
}

export class FramePlayer {
  private doc!: Document;
  private results: Record<string, SceneResult> = {};
  private opts!: Options;
  private plan!: Plan;
  private pos: Pos = { scene: 0, step: 0 };
  private mount: Mount | null = null;
  readonly vt = new VirtualTime();
  private clocked: Clocked;
  private viewport: HTMLElement;
  private faultEl: HTMLElement;
  private scale = 1;
  private size = { width: 1280, height: 720 };
  /** ms since the current state started, and the real time that matches `tAnchor` while playing. */
  private t = 0;
  private tAnchor = 0;
  private wallAnchor = 0;
  private playing = true;
  private looping = false;
  private transition: ViewTransition | null = null;
  private faults = 0;
  private queue: Promise<unknown> = Promise.resolve();
  private randomState: () => number = random('pp');
  /** Index of the last grid frame run in the mounted scene. */
  private frame = -1;

  constructor(
    private win: Window & typeof globalThis,
    private real: Real,
    private sink: Sink,
  ) {
    const d = win.document;
    const style = d.createElement('style');
    style.textContent = BASE_CSS;
    d.head.append(style);
    this.viewport = d.createElement('div');
    this.viewport.className = 'pp-viewport';
    this.faultEl = d.createElement('div');
    this.faultEl.className = 'pp-fault';
    this.faultEl.setAttribute('role', 'status');
    this.faultEl.innerHTML = alertIcon;
    this.faultEl.hidden = true;
    d.body.append(this.viewport, this.faultEl);
    this.clocked = new Clocked(d, () => this.playing);
    this.vt.onError = (e, phase) => this.mount?.fail(phase, e);
    this.vt.afterEach = () => this.clocked.sync(this.vt.now);
    this.installTime();
    // Errors the scene's code throws outside the player's calls: its own event handlers and promises.
    win.addEventListener('error', (ev) => this.mount?.fail('async', ev.error ?? ev.message));
    win.addEventListener('unhandledrejection', (ev) => this.mount?.fail('async', ev.reason));
    win.addEventListener('resize', () => this.fit());
    win.addEventListener('keydown', (ev) => this.onKey(ev.key, ev.timeStamp, ev));
    // On the window, since a running view transition takes the pointer events of the whole document.
    win.addEventListener('click', (ev) => {
      if ((ev.target as Element | null)?.closest?.('.pp-fault')) return;
      this.input({ type: 'next' }, 'click', ev.timeStamp);
    });
  }

  /** Scene code sees the player's clock and seeded randomness in place of the browser's. */
  /** The browser's own timers and clock, which the scene code no longer sees. */
  private native: Record<string, unknown> = {};

  private installTime() {
    const w = this.win;
    const vt = this.vt;
    for (const k of ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'Date'])
      this.native[k] = (w as unknown as Record<string, unknown>)[k];
    this.native.now = w.performance.now;
    w.setTimeout = ((fn: unknown, d?: number, ...a: unknown[]) => vt.setTimeout(fn, d, a)) as typeof w.setTimeout;
    w.setInterval = ((fn: unknown, d?: number, ...a: unknown[]) => vt.setTimeout(fn, d, a, true)) as typeof w.setInterval;
    w.clearTimeout = ((id: unknown) => vt.clear(id)) as typeof w.clearTimeout;
    w.clearInterval = ((id: unknown) => vt.clear(id)) as typeof w.clearInterval;
    w.requestAnimationFrame = (cb) => vt.requestFrame(cb);
    w.cancelAnimationFrame = (id) => vt.cancelFrame(id);
    if ('requestIdleCallback' in w)
      (w as unknown as { requestIdleCallback: unknown }).requestIdleCallback = (cb: (d: unknown) => void) =>
        vt.setTimeout(() => cb({ didTimeout: false, timeRemaining: () => 0 }), 0);
    Object.defineProperty(w.performance, 'now', { value: () => vt.now, configurable: true });
    const RealDate = w.Date;
    const EPOCH = RealDate.UTC(2000, 0, 1);
    class PlayerDate extends RealDate {
      constructor(...a: unknown[]) {
        if (a.length === 0) super(EPOCH + vt.now);
        else super(...(a as [number]));
      }
      static now() {
        return EPOCH + vt.now;
      }
    }
    w.Date = PlayerDate as DateConstructor;
    w.Math.random = () => this.randomState();
  }

  // ---- loading ----

  load(doc: Document, results: Record<string, SceneResult>, opts: Options) {
    this.doc = doc;
    this.results = results;
    this.opts = opts;
    this.size = opts.size ?? { width: 1280, height: 720 };
    this.plan = makePlan(doc, opts.settleMs ?? 60000);
    this.playing = opts.playing !== false;
    this.win.document.documentElement.style.setProperty('--pp-move-ms', `${opts.moveMs ?? 700}ms`);
    this.fit();
    for (const s of doc.scenes) {
      const r = results[s.id];
      if (r?.steps != null && r.steps !== Math.max(1, s.states))
        this.sink.warning({ kind: 'step-count', scene: s.id, detail: `${r.steps} designed, ${Math.max(1, s.states)} in the source` });
    }
    const start = opts.start;
    const si = start ? (typeof start.scene === 'number' ? start.scene : doc.scenes.findIndex((s) => s.id === start.scene)) : 0;
    const target = move(this.plan, this.pos, { type: 'go', scene: Math.max(0, si), step: start?.step ?? 0 });
    this.replay(target, 0);
    this.announce('load');
    this.loop();
  }

  private fit() {
    const W = this.win.innerWidth || this.size.width;
    const H = this.win.innerHeight || this.size.height;
    this.scale = Math.min(W / this.size.width, H / this.size.height);
    this.viewport.style.width = `${this.size.width}px`;
    this.viewport.style.height = `${this.size.height}px`;
    this.viewport.style.transform = `scale(${this.scale}) translate(-50%, -50%)`;
  }

  // ---- mounting and the clock ----

  private sceneAt(i: number): Scene {
    return this.doc.scenes[i];
  }

  private newMount(i: number): Mount {
    const scene = this.sceneAt(i);
    this.vt.reset(0);
    this.frame = -1;
    this.randomState = random('pp', scene.id);
    this.faultEl.hidden = true;
    const m = new Mount(
      {
        doc: this.win.document,
        lang: this.doc.lang,
        libs: this.opts.libs ?? {},
        t: () => this.vt.now - entryTime(this.plan, this.pos.scene, this.pos.step),
        time: () => this.vt.now,
        warn: (kind, element, detail) => this.sink.warning({ kind, scene: scene.id, element, detail }),
        fault: (phase, e) => this.onFault(scene.id, phase, e),
      },
      scene,
      this.results[scene.id] ?? null,
      this.size,
    );
    return m;
  }

  /** Swaps in a mount: the old root leaves, the new one runs its code at clock 0. */
  private attach(m: Mount, i: number) {
    this.mount?.destroy();
    this.mount = m;
    this.pos = { scene: i, step: 0 };
    this.viewport.append(m.root);
    m.run(this.win);
    this.clocked.sync(this.vt.now);
  }

  private onFault(scene: string, phase: string, e: unknown) {
    this.faults++;
    this.faultEl.hidden = false;
    const err = e as { message?: string; stack?: string } | null;
    const message = String(err && err.message ? err.message : e);
    this.faultEl.title = message;
    this.sink.fault({ scene, step: this.pos.step, phase, message, stack: err?.stack });
  }

  /** Runs the clock of the mounted scene to `t` ms into the current step. */
  /**
   * Runs the clock of the mounted scene to `t` ms into the current step. Frame callbacks run on a fixed grid of
   * scene time (60 per second), every grid frame on the way, so code that moves things a little each frame does
   * the same in a still as live. While settling a step, frames run only up to `FRAME_HORIZON_MS` into it and then
   * once at its end, which keeps a step past a long state fast.
   */
  private renderAt(t: number, settling = false) {
    const m = this.mount;
    if (!m) return;
    const E = entryTime(this.plan, this.pos.scene, this.pos.step);
    const target = E + t;
    const last = Math.floor(target / FRAME_MS + 1e-9);
    let k = this.frame + 1;
    if (settling) {
      const horizon = Math.min(last, Math.floor((E + FRAME_HORIZON_MS) / FRAME_MS));
      for (; k <= horizon; k++) this.runFrame(m, (k = this.skipIdle(m, k, horizon)), E);
      if (k <= last) {
        this.runFrame(m, last, E);
        k = last + 1;
      }
    } else {
      // A jump beyond MAX_FRAMES runs the last of them only; no still or live run reaches that within a step.
      if (last - k > MAX_FRAMES) k = last - MAX_FRAMES;
      for (; k <= last; k++) this.runFrame(m, (k = this.skipIdle(m, k, last)), E);
    }
    this.advanceTimers(m, target);
    this.t = t;
    m.tickCounters(t, duration(this.plan, this.pos.scene, this.pos.step));
    this.clocked.sync(this.vt.now);
  }

  /** The next grid frame from `k` on (up to `end`) where anything runs: frames with no frame callback, frame
   *  listener or count under way, and no timer due since the last, change nothing and are passed over. */
  private skipIdle(m: Mount, k: number, end: number): number {
    if (this.vt.pendingFrames || !m.idleFrames) return k;
    const due = Math.ceil(this.vt.nextDue() / FRAME_MS - 1e-9);
    return Math.max(k, Math.min(end, due));
  }

  private runFrame(m: Mount, k: number, E: number) {
    const at = k * FRAME_MS;
    this.advanceTimers(m, at);
    this.frame = k;
    // Frame code that reads layout (a letter's box mid-transition) sees the animations at this frame's time.
    this.clocked.sync(at);
    m.tickCounters(at - E, duration(this.plan, this.pos.scene, this.pos.step));
    this.vt.runFrames();
    m.emit('frame', { t: at - E, step: this.pos.step, time: at }, 'frame');
    this.clocked.sync(at);
  }

  private advanceTimers(m: Mount, to: number) {
    const dropped = this.vt.advance(to);
    if (dropped) this.sink.warning({ kind: 'timer-budget', scene: m.scene.id, detail: `${dropped} timer callbacks skipped` });
  }

  /** Runs the current step to its full duration, as moving past it requires. */
  private settle() {
    this.renderAt(duration(this.plan, this.pos.scene, this.pos.step), true);
  }

  private applyStep(k: number) {
    this.pos = { scene: this.pos.scene, step: k };
    this.mount!.setStep(k);
    this.clocked.sync(this.vt.now);
  }

  /** Mounts the target's scene fresh and replays every earlier step to the target at `t`, with no transition. */
  private replay(target: Pos, t: number) {
    const m = this.newMount(target.scene);
    this.attach(m, target.scene);
    for (let j = 0; j < target.step; j++) {
      this.settle();
      this.applyStep(j + 1);
    }
    this.renderAt(t);
  }

  // ---- moving ----

  private transitionMode(): TransitionMode {
    const m = this.opts.transition ?? 'auto';
    if (m === 'auto') return 'startViewTransition' in this.win.document ? 'view' : 'flip';
    if (m === 'view' && !('startViewTransition' in this.win.document)) return 'flip';
    return m;
  }

  /** Element ids handed over from the current frame to `target`: labels in both scenes, or carried through states. */
  private carried(target: Pos): Set<string> {
    const cur = this.sceneAt(this.pos.scene);
    if (target.scene === this.pos.scene) return carriedWithin(cur);
    const a = wordIds(cur);
    const b = wordIds(this.sceneAt(target.scene));
    return new Set([...a].filter((id) => b.has(id)));
  }

  private rects(ids: Set<string>) {
    const out = new Map<string, DOMRect>();
    const v = this.viewport.getBoundingClientRect();
    for (const id of ids) {
      const n = this.mount?.slots.get(id)?.node;
      if (!n || !n.isConnected) continue;
      const r = n.getBoundingClientRect();
      out.set(id, new DOMRect((r.x - v.x) / this.scale, (r.y - v.y) / this.scale, r.width / this.scale, r.height / this.scale));
    }
    return out;
  }

  private flip(before: Map<string, DOMRect>) {
    const after = this.rects(new Set(before.keys()));
    const ms = this.opts.flipMs ?? 400;
    for (const [id, a] of after) {
      const b = before.get(id)!;
      if (!a.width || !a.height) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const sx = b.width / a.width || 1;
      const sy = b.height / a.height || 1;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) continue;
      const node = this.mount!.slots.get(id)!.node;
      // The element scales about its own transform origin, so the move makes up for where that origin goes.
      const [ox, oy] = getComputedStyle(node).transformOrigin.split(' ').map((v) => parseFloat(v) || 0);
      const tx = dx - ox * (1 - sx);
      const ty = dy - oy * (1 - sy);
      node.animate([{ transform: `translate(${tx}px, ${ty}px) scale(${sx}, ${sy})` }, { transform: 'none' }], {
        duration: ms,
        easing: 'cubic-bezier(.2,.7,.2,1)',
        composite: 'add',
      });
    }
  }

  private nameCarried(ids: Set<string>) {
    for (const id of ids) {
      const n = this.mount?.slots.get(id)?.node;
      if (!n) continue;
      if (getComputedStyle(n).viewTransitionName !== 'none' && !n.style.viewTransitionName) continue;
      const name = vtName(id);
      n.style.viewTransitionName = name;
      // Scene code may have cloned the element (a torn copy, a reflection) with the name it carried then; a name
      // held twice aborts the transition, so only the word element keeps it.
      for (const o of this.win.document.querySelectorAll<HTMLElement>('[style*="view-transition-name"]'))
        if (o !== n && o.style.viewTransitionName === name) o.style.viewTransitionName = '';
    }
  }

  /** Moves to `target`. A forward move runs the current step to its end first; others replay the target. */
  private async goTo(target: Pos, cause: Cause, startAt?: number, inputAt?: number) {
    if (!this.mount) return;
    if (target.scene === this.pos.scene && target.step === this.pos.step && cause !== 'api') return;
    this.transition?.skipTransition();
    this.transition = null;
    this.appliedAt = 0;
    const forward = isForward(this.plan, this.pos, target);
    const cross = target.scene !== this.pos.scene;
    const mode = this.transitionMode();
    const result = this.results[this.sceneAt(this.pos.scene).id];
    const useView = mode === 'view' && (cross || !forward || result?.viewTransition !== false);
    const ids = mode === 'none' ? new Set<string>() : this.carried(target);
    const s0 = this.real.now();
    // When the move began: a timed step's due time, the input's own time, else now. Live, the new step's clock
    // starts there, so the frames the move paints show the time since its input, as a still at that t does.
    const begun = startAt ?? inputAt ?? s0;
    // Live, a move into the next scene leaves the old one at once: settling it would only change the picture it
    // fades out from (to its step's end) and cost its timers' work before the move can start. A still settles, so
    // its frames stay a function of (scene, step, t).
    if (forward && !(cross && this.playing)) this.settle();
    const settleMs = this.real.now() - s0;

    let workMs = 0;
    const update = () => {
      const w0 = this.real.now();
      if (forward && !cross) this.applyStep(target.step);
      else if (forward && cross) this.attach(this.newMount(target.scene), target.scene);
      else this.replay(target, 0);
      if (useView) this.nameCarried(ids);
      // A timed step starts at the real moment its predecessor ran out, a live move at its input, so time is
      // neither lost nor gained.
      const tStart = this.playing ? Math.max(0, this.real.now() - begun) : 0;
      this.wallAnchor = this.real.now();
      this.tAnchor = tStart;
      this.clocked.viewTransitionAt = this.vt.now;
      this.renderAt(tStart);
      workMs = this.real.now() - w0;
      this.appliedAt = this.real.now();
    };

    if (useView) {
      this.nameCarried(ids);
      // A move to another scene, back or by a jump takes the move's duration and easing; a step forward keeps the
      // scene's own.
      const root = this.win.document.documentElement;
      if (cross || !forward) root.dataset.ppMove = '';
      else delete root.dataset.ppMove;
      const tr = (this.win.document as unknown as { startViewTransition(cb: () => void): ViewTransition }).startViewTransition(update);
      this.transition = tr;
      tr.ready.then(
        () => {
          this.clocked.sync(this.vt.now);
          if (this.transition !== tr || !this.playing) return;
          this.syncTime();
          this.clocked.align(entryTime(this.plan, this.pos.scene, this.pos.step) + this.t);
        },
        (e: unknown) => this.mount && this.sink.warning({ kind: 'view-transition-skipped', scene: this.mount.scene.id, detail: String((e as Error)?.message ?? e) }),
      );
      tr.finished
        .catch(() => {})
        .finally(() => {
          if (this.transition !== tr) return;
          this.transition = null;
          delete root.dataset.ppMove;
        });
      await tr.updateCallbackDone.catch(() => {});
    } else {
      const before = mode === 'flip' ? this.rects(ids) : null;
      update();
      if (before) {
        this.flip(before);
        this.clocked.sync(this.vt.now);
      }
    }
    this.announce(cause, inputAt, { settleMs, workMs, appliedAt: this.appliedAt });
  }

  private announce(cause: Cause, inputAt?: number, cost?: { settleMs: number; workMs: number; appliedAt: number }) {
    const { appliedAt, ...work } = cost ?? { appliedAt: 0 };
    const base = { ...this.position(), ...work };
    if (inputAt == null) {
      this.sink.state({ ...base, cause });
      return;
    }
    const appliedMs = appliedAt ? appliedAt - inputAt : undefined;
    // Latency is measured to the first frame painted after the step.
    this.real.raf(() => this.sink.state({ ...base, cause, appliedMs, latencyMs: this.real.now() - inputAt }));
  }

  /** Queues a move so moves never interleave. */
  private enqueue<T>(fn: () => Promise<T> | T): Promise<T> {
    const p = this.queue.then(fn, fn);
    this.queue = p.catch(() => {});
    return p;
  }

  input(m: Move, cause: Cause, inputAt?: number) {
    return this.enqueue(async () => {
      const target = move(this.plan, this.pos, m);
      if (target.scene === this.pos.scene && target.step === this.pos.step) return this.position();
      this.syncTime();
      await this.goTo(target, cause, undefined, inputAt);
      return this.position();
    });
  }

  private onKey(key: string, at: number, ev?: KeyboardEvent) {
    let m: Move | null = null;
    if (NEXT_KEYS.has(key)) m = { type: 'next' };
    else if (PREV_KEYS.has(key)) m = { type: 'prev' };
    else if (key === 'Home') m = { type: 'first' };
    else if (key === 'End') m = { type: 'last' };
    if (!m) return;
    ev?.preventDefault();
    this.input(m, 'key', at);
  }

  /** A key forwarded by the host, timed from when it arrived. */
  hostKey(key: string) {
    this.onKey(key, this.real.now());
  }

  // ---- the clock ----

  /** Brings `t` up to the real time while playing. */
  private syncTime() {
    if (this.playing) this.t = this.tAnchor + (this.real.now() - this.wallAnchor);
  }

  private loop() {
    if (this.looping || !this.playing) return;
    this.looping = true;
    this.wallAnchor = this.real.now();
    this.tAnchor = this.t;
    const tick = () => {
      if (!this.playing) {
        this.looping = false;
        return;
      }
      this.real.raf(tick);
      if (this.advancing) return;
      this.syncTime();
      if (this.advanceIfDue()) return;
      this.renderAt(this.t);
      // A frame comes only every 16 ms or so; a timed step that runs out before the next one gets a timer of its own.
      const after = this.plan.scenes[this.pos.scene]?.after[this.pos.step];
      if (after != null && after - this.t < 40 && !this.dueTimer) {
        this.dueTimer = true;
        this.real.setTimeout(() => {
          this.dueTimer = false;
          if (!this.playing || this.advancing) return;
          this.syncTime();
          this.advanceIfDue();
        }, Math.max(0, after - this.t));
      }
    };
    this.real.raf(tick);
  }

  private dueTimer = false;

  /** Moves on when the current step has a duration and it ran out. */
  private advanceIfDue(): boolean {
    const after = this.plan.scenes[this.pos.scene]?.after[this.pos.step];
    if (after == null || this.t < after) return false;
    const next = move(this.plan, this.pos, { type: 'next' });
    if (next.scene === this.pos.scene && next.step === this.pos.step) return false;
    // The real moment the duration ran out: the next step's clock starts there, and its lateness counts from there.
    const dueAt = this.real.now() - (this.t - after);
    this.advancing = true;
    this.enqueue(() => this.goTo(next, 'timer', dueAt, dueAt)).finally(() => (this.advancing = false));
    return true;
  }

  private advancing = false;
  private appliedAt = 0;

  play() {
    this.playing = true;
    this.wallAnchor = this.real.now();
    this.tAnchor = this.t;
    this.loop();
    return this.position();
  }

  async pause() {
    // The paused frame is the one at the reported t, so it is rendered at that t.
    this.syncTime();
    this.playing = false;
    this.renderAt(this.t);
    const p = this.position();
    await this.painted();
    return p;
  }

  /** Shows the current step at `t`. Forward runs the clock on; backward replays the frame from the step's start. */
  seek(t: number) {
    return this.enqueue(async () => {
      this.syncTime();
      this.playing = false;
      if (t >= this.t) this.renderAt(t);
      else await this.stillAt(this.pos, t);
      return this.position();
    });
  }

  tick(ms: number) {
    return this.enqueue(() => {
      this.syncTime();
      this.playing = false;
      this.renderAt(this.t + Math.max(0, ms));
      return this.position();
    });
  }

  /** The frame of (scene, step) at `t`, reached as next() reaches it, with the clock paused. */
  still(scene: number | string, step: number, t: number) {
    return this.enqueue(async () => {
      this.playing = false;
      const si = typeof scene === 'number' ? scene : this.doc.scenes.findIndex((s) => s.id === scene);
      const target = move(this.plan, this.pos, { type: 'go', scene: Math.max(0, si), step });
      await this.stillAt(target, t);
      return this.position();
    });
  }

  private async stillAt(target: Pos, t: number) {
    this.playing = false;
    this.transition?.skipTransition();
    this.transition = null;
    const prev = move(this.plan, target, { type: 'prev' });
    if (prev.scene === target.scene && prev.step === target.step) this.replay(target, 0);
    else {
      this.replay(prev, 0);
      await this.goTo(target, 'api');
    }
    const tr = this.transition as ViewTransition | null;
    if (tr) await tr.ready.catch(() => {});
    this.renderAt(t);
    await this.painted();
  }

  /** Resolves once the frame now in the document has been painted. */
  private painted() {
    return new Promise<void>((r) => this.real.raf(() => this.real.raf(() => r())));
  }

  /** New words, or new results for some scenes: refills in place when only words changed, else remounts. */
  update(doc: Document, results?: Record<string, SceneResult>) {
    return this.enqueue(() => {
      const t0 = this.real.now();
      const curId = this.sceneAt(this.pos.scene).id;
      const changedResult = results && results[curId] !== undefined && results[curId] !== this.results[curId];
      if (results) this.results = { ...this.results, ...results };
      const old = this.sceneAt(this.pos.scene);
      this.doc = doc;
      this.plan = makePlan(doc, this.opts.settleMs ?? 60000);
      const si = doc.scenes.findIndex((s) => s.id === curId);
      const scene = doc.scenes[si];
      const sameShape =
        scene &&
        scene.states === old.states &&
        scene.elements.map((e) => `${e.id}:${e.kind}:${e.state}`).join() === old.elements.map((e) => `${e.id}:${e.kind}:${e.state}`).join();
      this.syncTime();
      if (scene && sameShape && !changedResult && this.mount) {
        this.mount.patch(scene);
        this.pos = { scene: si, step: this.pos.step };
      } else {
        const target = move(this.plan, this.pos, { type: 'go', scene: si < 0 ? this.pos.scene : si, step: this.pos.step });
        this.replay(target, this.t);
      }
      this.announce('api');
      return { ms: this.real.now() - t0, remounted: !(scene && sameShape && !changedResult) };
    });
  }

  position(): Position {
    this.syncTime();
    const sc = this.plan.scenes[this.pos.scene];
    return {
      scene: sc?.id ?? '',
      sceneIndex: this.pos.scene,
      scenes: this.plan.scenes.length,
      step: this.pos.step,
      steps: sc?.steps ?? 0,
      t: this.t,
      playing: this.playing,
      status: this.mount?.faulted ? 'unknown' : 'ok',
    };
  }

  inspect(): Inspection {
    const d = this.win.document;
    const ids = this.mount ? wordIds(this.mount.scene) : new Set<string>();
    const orphans: string[] = [];
    for (const n of d.querySelectorAll<HTMLElement>('[data-pp]')) {
      const id = n.dataset.pp!;
      const inRoot = this.mount?.root.contains(n);
      if (!ids.has(id) || !inRoot) orphans.push(id);
    }
    // Scene roots the player mounted; generated markup may carry the class itself.
    const roots = d.querySelectorAll('[data-pp-scene]').length;
    if (roots !== 1) orphans.push(`${roots} scene roots`);
    return { position: this.position(), words: this.mount?.readback() ?? [], orphans, roots, faults: this.faults };
  }

  /** Where each word element of the current step is on the stage and how many of its letters are cut off: by the
   *  stage's edge or by an ancestor that clips. Elements hidden at this step (no opacity, not displayed) count as
   *  not shown and are not checked. */
  measure(): Measurement {
    const m = this.mount;
    if (!m) return { position: this.position(), words: [], faults: this.faults };
    const v = this.viewport.getBoundingClientRect();
    const k = this.scale;
    const toStage = (r: DOMRect) => ({ x: (r.x - v.x) / k, y: (r.y - v.y) / k, w: r.width / k, h: r.height / k });
    const stage = { x: 0, y: 0, w: this.size.width, h: this.size.height };
    const clips: [Element, ReturnType<typeof toStage>][] = [];
    const words = [...m.slots.values()].map((slot): WordBox => {
      const n = slot.node;
      let opacity = 1;
      let hidden = false;
      clips.length = 0;
      for (let e: Element | null = n; e && e !== m.root.parentElement; e = e.parentElement) {
        const cs = this.win.getComputedStyle(e);
        opacity *= Number(cs.opacity);
        if (cs.display === 'none' || cs.visibility === 'hidden') hidden = true;
        if (e !== n && cs.overflow !== 'visible' && cs.overflow !== '') clips.push([e, toStage(e.getBoundingClientRect())]);
      }
      const box = toStage(n.getBoundingClientRect());
      const shown = !hidden && opacity > 0.05 && box.w > 0 && box.h > 0;
      const parts = [...n.querySelectorAll('.pp-ch')];
      const units = parts.length ? parts : [...n.querySelectorAll('.pp-line')];
      let cut = 0;
      if (shown)
        for (const u of units) {
          const r = toStage(u.getBoundingClientRect());
          if (r.w * r.h === 0) continue;
          let vis = cross(r, stage);
          for (const [, c] of clips) vis = vis && cross(vis, c);
          if (!vis || vis.w * vis.h < 0.5 * r.w * r.h) cut++;
        }
      return { id: slot.id, box, letters: units.length, cut, shown };
    });
    return { position: this.position(), words, faults: this.faults };
  }

  /** The stage as a JPEG, drawn from the page itself (the frame has no screenshot of its own). */
  async capture(scale = 0.5): Promise<string> {
    const m = this.mount;
    if (!m) throw new Error('no scene');
    // The capture library waits on the browser's timers, which the paused player clock would never fire.
    const w = this.win as unknown as Record<string, unknown>;
    const swapped: Record<string, unknown> = {};
    for (const [k, f] of Object.entries(this.native)) {
      if (k === 'now') continue;
      swapped[k] = w[k];
      w[k] = f;
    }
    const now = Object.getOwnPropertyDescriptor(this.win.performance, 'now');
    let sandbox: { remove(): void } | null = null;
    Object.defineProperty(this.win.performance, 'now', { value: this.native.now, configurable: true });
    try {
      sandbox = this.styleSandbox();
      const opts = { width: this.size.width, height: this.size.height, scale, quality: 0.8, sandbox };
      return await domToJpeg(m.root, opts as unknown as { width: number });
    } finally {
      sandbox?.remove();
      Object.assign(w, swapped);
      if (now) Object.defineProperty(this.win.performance, 'now', now);
    }
  }

  /** Where the capture library reads each element's default styles. It would make an iframe for that, which this
   *  frame's opaque origin cannot reach into; a shadow root with every inherited style reset gives the same
   *  defaults. Shaped as the iframe the library expects (contentWindow.document, getComputedStyle, remove). */
  private styleSandbox() {
    const d = this.win.document;
    const host = d.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden';
    const shadow = host.attachShadow({ mode: 'open' });
    const body = d.createElement('div');
    body.style.cssText = 'all:initial';
    shadow.append(body);
    d.body.append(host);
    const doc = { body, createElement: (n: string) => d.createElement(n), createElementNS: (ns: string, n: string) => d.createElementNS(ns, n) };
    return { contentWindow: { document: doc, getComputedStyle: (e: Element, p?: string | null) => this.win.getComputedStyle(e, p) }, remove: () => host.remove() };
  }

  /** Reads the words back from a drawing marked `data-pp-draws="<id>"` (a canvas or an SVG) and compares its ink
   *  glyph by glyph with the exact words. */
  async checkDrawing(id: string): Promise<DrawingCheck> {
    const m = this.mount;
    const fail = (reason: string): DrawingCheck => ({ id, text: '', read: '', glyphs: [], score: 0, pass: false, reason });
    if (!m) return fail('no scene');
    const slot = m.slots.get(id);
    if (!slot) return fail('no such element');
    const target = m.root.querySelector<HTMLElement>(`[data-pp-draws="${CSS.escape(id)}"]`);
    if (!target) return fail('no drawing');
    const d = this.win.document;
    let w: number, h: number, data: Uint8ClampedArray;
    if (target instanceof HTMLCanvasElement) {
      w = target.width;
      h = target.height;
      data = target.getContext('2d')!.getImageData(0, 0, w, h).data;
    } else if (target instanceof SVGSVGElement) {
      const box = target.getBoundingClientRect();
      w = Math.max(1, Math.round(box.width / this.scale));
      h = Math.max(1, Math.round(box.height / this.scale));
      // Drawn on its own, at its own size: its placement on the stage (position, offsets, transforms) stays behind.
      const copy = target.cloneNode(true) as SVGSVGElement;
      copy.removeAttribute('style');
      copy.removeAttribute('class');
      copy.setAttribute('width', String(w));
      copy.setAttribute('height', String(h));
      const xml = new XMLSerializer().serializeToString(copy);
      const img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
      await img.decode();
      const c = d.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d')!.drawImage(img, 0, 0, w, h);
      data = c.getContext('2d')!.getImageData(0, 0, w, h).data;
    } else return fail('a drawing is a canvas or an svg');
    const g = m.lastGeometry(id) ?? m.geometry(id)!;
    const r = readBack(d, slot.lines, g.font, { mask: inkMask(data, w, h), w, h });
    return { id, text: slot.lines.join('\n'), read: r.read, glyphs: r.glyphs, score: r.score, pass: r.pass, reason: (r as { reason?: string }).reason };
  }
}
