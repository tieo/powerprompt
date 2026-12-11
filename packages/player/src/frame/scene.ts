// One mounted scene: its root, its generated markup, styles and code, and its word elements, which only the player
// writes. Generated code that changes a word element's text is undone before the next paint and reported.
import type { Element, Scene } from '@powerprompt/syntax';
import { entryAt } from '../core/plan.js';
import { countLines, countProgress, type CountOptions } from '../core/count.js';
import { expectedLines } from '../core/lines.js';
import { rand, random } from '../core/rand.js';
import type { SceneResult, WarningKind } from '../types.js';
import { fill, shownLines } from './fill.js';
import { geometryOf, type Geometry, type GeometryOptions } from './geometry.js';
import { wordElements } from '../core/words.js';

export interface MountContext {
  doc: globalThis.Document;
  /** The file's language, the fallback for quote glyphs. */
  lang: string | null;
  libs: Record<string, string>;
  /** Clock time since the state started, and since the scene started. */
  t(): number;
  time(): number;
  warn(kind: WarningKind, element?: string, detail?: string): void;
  fault(phase: string, e: unknown): void;
}

type Listener = (detail: Record<string, unknown>) => void;


/** What a render may not carry: external loads and CSS `content` strings, which put words on screen the player
 *  did not insert. */
export function inspectResult(r: SceneResult): { kind: WarningKind; detail: string }[] {
  const found: { kind: WarningKind; detail: string }[] = [];
  const all = `${r.css || ''}\n${r.html || ''}`;
  if (/@import|url\(\s*['"]?https?:|<script[^>]*src=|<link[^>]*href=\s*['"]?https?:/i.test(all))
    found.push({ kind: 'external-load', detail: 'markup or styles load from the network' });
  const re = /content\s*:\s*(['"])((?:(?!\1).)+)\1/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(all))) found.push({ kind: 'css-content', detail: m[2] });
  return found;
}

interface WordSlot {
  id: string;
  entries: Element[];
  node: HTMLElement;
  /** The entry shown now and the lines it put in. */
  entry: Element | null;
  /** The lines the player put in: the source's words, or a count in progress. */
  lines: string[];
  drawn: boolean;
  /** Progress of this step's count, 1 when none runs. */
  progress: number;
}

export class Mount {
  readonly root: HTMLElement;
  readonly slots = new Map<string, WordSlot>();
  step = 0;
  faulted = false;
  private listeners: Record<string, Listener[]> = {};
  private observer: MutationObserver;
  private filling = false;
  private warned = new Set<string>();
  private geometries = new Map<string, Geometry>();
  /** Counters by element id, each for one step. */
  private counters = new Map<string, CountOptions & { step: number }>();

  constructor(
    private ctx: MountContext,
    public scene: Scene,
    readonly result: SceneResult | null,
    readonly size: { width: number; height: number },
  ) {
    const doc = ctx.doc;
    const root = doc.createElement('div');
    root.className = 'pp-stage';
    root.id = scene.id;
    root.dataset.ppScene = scene.id;
    root.dataset.step = '0';
    root.style.width = `${size.width}px`;
    root.style.height = `${size.height}px`;
    if (result?.css) {
      const style = doc.createElement('style');
      style.dataset.ppCss = '';
      style.textContent = result.css;
      root.append(style);
    }
    const body = doc.createElement('template');
    body.innerHTML = result?.html ?? '';
    // Scripts inside markup do not run: the scene's code is `js`, run by the player.
    for (const s of body.content.querySelectorAll('script')) s.remove();
    root.append(body.content);
    this.root = root;
    if (!result) {
      // Never designed: the words alone on plain paper, large and centred, until a result comes.
      root.classList.add('pp-bare');
      ctx.warn('missing-result', undefined, scene.id);
    }
    else for (const w of inspectResult(result)) ctx.warn(w.kind, undefined, w.detail);

    const byId = new Map<string, Element[]>();
    for (const e of wordElements(scene)) (byId.get(e.id) ?? byId.set(e.id, []).get(e.id)!).push(e);
    for (const [id, entries] of byId) {
      let node = this.find(id);
      if (!node) {
        // A missing word element breaks the contract; the words still appear, unstyled, at the end of the scene.
        node = doc.createElement('div');
        node.dataset.pp = id;
        node.dataset.ppFallback = '';
        root.append(node);
        ctx.warn('missing-element', id);
      }
      node.dataset.pp = id;
      this.slots.set(id, { id, entries, node, entry: null, lines: [], drawn: false, progress: 1 });
    }
    this.fillAll();
    this.observer = new MutationObserver(() => this.guard());
    this.observer.observe(root, { subtree: true, childList: true, characterData: true });
  }

  private find(id: string): HTMLElement | null {
    const sel = CSS.escape(id);
    return (
      this.root.querySelector<HTMLElement>(`[data-pp="${sel}"]`) ?? this.root.querySelector<HTMLElement>(`[id="${sel}"]`)
    );
  }

  private langOf(e: Element) {
    return e.lang ?? this.scene.lang ?? this.ctx.lang;
  }

  private fillSlot(s: WordSlot, force: boolean) {
    const e = entryAt(s.entries, this.step);
    if (!force && s.entry === e) return;
    s.entry = e;
    this.filling = true;
    const c = this.counters.get(s.id);
    const shape = c && c.step === this.step && s.progress < 1 ? (ls: Parameters<typeof countLines>[0]) => countLines(ls, s.progress, c) : undefined;
    s.lines = fill(s.node, { kind: e.kind, words: e.words!, lang: this.langOf(e), columns: e.columns }, shape);
    this.filling = false;
  }

  /** Whether a frame does nothing here: no frame listener, and no count of the current step under way. */
  get idleFrames(): boolean {
    if (this.listeners.frame?.length) return false;
    for (const s of this.slots.values()) {
      const c = this.counters.get(s.id);
      if (c && c.step === this.step && s.progress < 1) return false;
    }
    return true;
  }

  /** Sets every count of the current step to `t` ms into a step lasting `stateMs`; at the end each shows its words. */
  tickCounters(t: number, stateMs: number) {
    let refilled = false;
    for (const s of this.slots.values()) {
      const c = this.counters.get(s.id);
      const p = c && c.step === this.step ? countProgress(c, t, stateMs) : 1;
      if (p === s.progress) continue;
      s.progress = p;
      this.fillSlot(s, true);
      refilled = true;
    }
    if (refilled) this.guard();
  }

  private fillAll(force = false) {
    for (const s of this.slots.values()) this.fillSlot(s, force);
    // Checking instead of dropping the pending records: scene code may have changed other words in the same task.
    if (this.observer) this.guard();
  }

  private isExact(s: WordSlot) {
    const shown = shownLines(s.node);
    return (
      (s.node.textContent ?? '') === s.lines.join('') &&
      shown.length === s.lines.length &&
      shown.every((l, i) => l === s.lines[i])
    );
  }

  /** Undoes any change generated code made to the words, before it is painted. */
  private guard() {
    if (this.filling) return;
    for (const s of this.slots.values()) {
      if (!this.root.contains(s.node)) {
        this.root.append(s.node);
        this.warnOnce('missing-element', s.id, 'generated code removed it');
      }
      if (!this.isExact(s)) {
        this.fillSlot(s, true);
        this.warnOnce('words-overwritten', s.id);
      }
    }
    this.observer.takeRecords();
  }

  private warnOnce(kind: WarningKind, id: string, detail?: string) {
    const k = `${kind}:${id}`;
    if (this.warned.has(k)) return;
    this.warned.add(k);
    this.ctx.warn(kind, id, detail);
  }

  /** Runs the libraries and the scene's code; the root must be in the document so the code can measure. */
  run(globals: Window & typeof globalThis) {
    const r = this.result;
    if (!r) return;
    for (const name of r.libs ?? []) {
      const src = this.ctx.libs[name];
      if (src == null) {
        this.ctx.warn('missing-lib', undefined, name);
        continue;
      }
      try {
        (0, eval)(src);
        const g = (globals as unknown as { gsap?: { ticker?: { lagSmoothing(n: number): void }; registerPlugin(...p: unknown[]): void } }).gsap;
        if (name === 'gsap' && g) {
          // gsap shortens big time jumps by default; the player's jumps (stills, settling a state) must stay exact.
          g.ticker?.lagSmoothing(0);
          if (this.ctx.libs.Flip) {
            (0, eval)(this.ctx.libs.Flip);
            const flip = (globals as unknown as { Flip?: unknown }).Flip;
            if (flip) g.registerPlugin(flip);
          }
        }
      } catch (e) {
        this.fail('lib', e);
      }
    }
    if (!r.js) return;
    const js = String(r.js);
    let fn: (root: HTMLElement, pp: unknown) => unknown;
    try {
      fn = new Function('root', 'pp', js) as typeof fn;
    } catch (e) {
      try {
        // The contract asks for a function body; a whole function expression is accepted too.
        fn = new Function('root', 'pp', `return (${js})(root, pp);`) as typeof fn;
      } catch {
        this.fail('mount', e);
        return;
      }
    }
    try {
      fn(this.root, this.api());
    } catch (e) {
      this.fail('mount', e);
    }
    this.guard();
  }

  fail(phase: string, e: unknown) {
    this.faulted = true;
    this.root.dataset.ppStatus = 'unknown';
    this.ctx.fault(phase, e);
  }

  private api() {
    const self = this;
    const steps = Math.max(1, this.scene.states);
    return Object.freeze({
      steps,
      get step() {
        return self.step;
      },
      get state() {
        return self.step;
      },
      /** ms since the current state started. */
      get t() {
        return self.ctx.t();
      },
      /** ms since the scene started. */
      get time() {
        return self.ctx.time();
      },
      scene: Object.freeze({ id: this.scene.id, look: this.scene.look, lang: this.scene.lang ?? this.ctx.lang }),
      on(ev: string, fn: Listener) {
        (self.listeners[ev] ??= []).push(fn);
      },
      rand,
      random,
      /** Counts the numbers of an element's words up to their values; the player writes every frame of it. */
      count(id: string, opts: CountOptions = {}) {
        if (!self.slots.has(id)) throw new Error(`pp.count: no word element ${id}`);
        self.counters.set(id, { ...opts, step: opts.step ?? self.step });
      },
      el(id: string) {
        return self.slots.get(id)?.node ?? null;
      },
      words(id: string) {
        const s = self.slots.get(id);
        if (!s || !s.entry) return null;
        return { plain: s.entry.words!.plain, lines: [...s.lines] };
      },
      geometry(id: string, opts?: GeometryOptions) {
        return self.geometry(id, opts);
      },
    });
  }

  geometry(id: string, opts: GeometryOptions = {}): Geometry | null {
    const s = this.slots.get(id);
    if (!s) return null;
    const cs = getComputedStyle(s.node);
    const font = opts.font ?? `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const g = geometryOf(this.ctx.doc, s.lines, font, opts);
    s.drawn = true;
    s.node.dataset.ppDrawn = '';
    this.geometries.set(id, g);
    return g;
  }

  lastGeometry(id: string) {
    return this.geometries.get(id) ?? null;
  }

  emit(ev: string, detail: Record<string, unknown>, phase = ev) {
    for (const fn of this.listeners[ev] ?? []) {
      try {
        fn(detail);
      } catch (e) {
        this.fail(phase, e);
      }
    }
    this.guard();
  }

  setStep(k: number) {
    const from = this.step;
    this.step = k;
    this.root.dataset.step = String(k);
    this.fillAll();
    this.emit('step', { step: k, from });
    this.root.dispatchEvent(new CustomEvent('pp-step', { detail: { step: k, from } }));
  }

  /** A words-only edit: the same elements with new words. */
  patch(scene: Scene) {
    this.scene = scene;
    const byId = new Map<string, Element[]>();
    for (const e of wordElements(scene)) (byId.get(e.id) ?? byId.set(e.id, []).get(e.id)!).push(e);
    for (const [id, entries] of byId) {
      const s = this.slots.get(id);
      if (s) s.entries = entries;
    }
    this.fillAll(true);
    this.emit('patch', {});
  }

  readback() {
    return [...this.slots.values()].map((s) => {
      const e = s.entry;
      const source = e ? expectedLines(e.words!, e.kind, this.langOf(e)) : [];
      const shown = shownLines(s.node);
      return {
        id: s.id,
        plain: e?.words?.plain ?? '',
        expected: e?.kind === 'table' ? [...s.lines] : source,
        shown,
        // Exactly what the player wrote: the source's words, or the frame of a count the scene asked for.
        exact: this.isExact(s),
        counting: s.progress < 1,
        drawn: s.drawn,
      };
    });
  }

  destroy() {
    this.observer.disconnect();
    this.root.remove();
  }
}

/** The element ids of a scene that show words. */
export function wordIds(scene: Scene): Set<string> {
  return new Set(wordElements(scene).map((e) => e.id));
}

/** Ids carried within a scene: one label with words in more than one state. */
export function carriedWithin(scene: Scene): Set<string> {
  const n = new Map<string, number>();
  for (const e of wordElements(scene)) n.set(e.id, (n.get(e.id) ?? 0) + 1);
  return new Set([...n].filter(([, c]) => c > 1).map(([id]) => id));
}
