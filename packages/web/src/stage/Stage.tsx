import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Button, Dialog, Popover } from 'react-aria-components';
import { RotateCcw, X } from 'lucide-react';
import type { StateEvent } from '@powerprompt/player';
import { pricingOf, useApp, useCanRun, type Store } from '../app/store';
import type { Problem } from '../fixtures/states';
import { estimate, estimateText } from '../model/estimates';
import { duration, modelName } from '../model/format';
import type { SceneUpdate } from '../model/updates';
import { CircleDashed, CircleX, LoaderCircle, TriangleAlert } from '../ui/icons';
import { usePlayer } from './PlayerFrame';
import { sameSpot } from '../model/locate';
import { StageSync } from './sync';

const W = 1280;

/** Runs `fn` once the main thread is idle, within 300 ms. */
const whenIdle = (fn: () => void) =>
  typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 300 }) : setTimeout(fn, 0);

/**
 * A player that shows the spot under the cursor, live: words arrive through the player's update path, moves
 * through go, and a click or key in the frame moves the cursor to where the player went.
 */
export function useLive(store: Store) {
  const good = useApp(store, (s) => s.good);
  const results = useApp(store, (s) => s.results);
  const spot = useApp(store, (s) => s.spot);
  const sync = useRef<StageSync | null>(null);
  const sent = useRef({ doc: good, results });
  /** When the store's subscription last handed a move to the player. */
  const askedAt = useRef(0);
  /** The spot the player moved to by itself, for the cursor to follow. */
  const follow = useRef<{ scene: string; step: number } | null>(null);
  const followPlayer = () => {
    const to = follow.current;
    follow.current = null;
    if (!to) return;
    store.goTo(to);
    // Where the cursor cannot follow (a model the player has not taken yet), the player goes back to the cursor.
    void sync.current?.show(store.get().spot);
    // A click gave the frame focus; keys belong to the stage around it, which handles them for the workspace.
    if (document.activeElement?.tagName === 'IFRAME') host.current?.closest<HTMLElement>('[tabindex]')?.focus();
  };
  const loaded = useRef<{ scene: string; step: number } | null>(null);
  const onState = (e: StateEvent) => {
    if (e.cause === 'load') {
      loaded.current = { scene: e.scene, step: e.step };
      return;
    }
    // The player's own split of a move: running the old step to its end, and applying the new one.
    const cost = e as StateEvent & { settleMs?: number; workMs?: number };
    if (e.cause === 'api' && cost.settleMs != null) store.metrics.moveCost.push({ settle: cost.settleMs, work: cost.workMs ?? 0 });
    if (e.cause === 'api') return;
    sync.current?.moved({ scene: e.scene, step: e.step });
    // The cursor follows when the main thread is idle: the frame shares it, and the page's render of the new spot
    // (30 ms and more) would otherwise hold back the first frames of the move the player just started.
    const first = !follow.current;
    follow.current = { scene: e.scene, step: e.step };
    if (first) whenIdle(followPlayer);
  };
  const { host, player } = usePlayer(good, results, spot, { playing: true, onState });
  useEffect(() => {
    if (!player) return;
    const s = (sync.current = new StageSync(player));
    // The cursor can move while the frame boots. Only the frame knows where it actually started.
    if (loaded.current) s.moved(loaded.current);
    // A move goes to the player the moment the store takes it, before React renders the page around it: the frame
    // shares the page's main thread in browsers that keep sandboxed frames in process, so that render would come
    // first. A new model goes in through the effect below, which moves after it.
    let last = store.get().spot;
    const off = store.subscribe(() => {
      const st = store.get();
      if (st.spot === last) return;
      last = st.spot;
      if (st.good !== sent.current.doc || st.results !== sent.current.results) return;
      askedAt.current = performance.now();
      // The move's clock starts at this input, which runs the store's listeners in its own task.
      void s.show(st.spot, performance.timeOrigin + askedAt.current);
    });
    return () => {
      off();
      s.reset();
    };
  }, [player, store]);
  useEffect(() => {
    const s = sync.current;
    if (!player || !s) return;
    const docChanged = sent.current.doc !== good;
    const resultsChanged = sent.current.results !== results;
    sent.current = { doc: good, results };
    (async () => {
      if (resultsChanged) await player.update(good, results);
      else if (docChanged) {
        const editAt = store.editAt;
        await s.setDoc(good);
        // From the keystroke to the words in the frame's document (update resolves once they are there).
        const ms = performance.now() - editAt;
        store.metrics.swapMs.push(ms);
        if (ms > 100) console.warn(`words reached the stage after ${Math.round(ms)} ms`);
      }
      // The cursor may have moved while the model went in; the spot to show is the one wanted now.
      // This move's own time, taken now: show() resolves once the player stands on the spot wanted last, which a
      // later move's effect awaits as well.
      const movedAt = !docChanged && !resultsChanged ? store.moveAt : 0;
      if (movedAt > 0) store.moveAt = 0;
      const want = store.get().spot;
      const asked = movedAt > 0 && askedAt.current >= movedAt ? askedAt.current : performance.now();
      await s.show(want);
      // A move a later one overtook has no time of its own to report.
      if (movedAt > 0 && sameSpot(s.spot, want)) {
        // From the cursor move to the player standing on the new step, split at the moment the stage asked the player.
        const end = performance.now();
        const ms = end - movedAt;
        store.metrics.moveSplit.push({ render: asked - movedAt, player: end - asked });
        store.metrics.moveMs.push(ms);
        if (ms > 100) console.warn(`the stage reached the cursor after ${Math.round(ms)} ms`);
      }
    })().catch((e) => console.error('stage update failed', e));
  }, [player, good, results, spot]);
  return { host, ready: !!player };
}

/** The scene under the cursor with its update and problems. */
export function Stage({ store, width, onPaint }: { store: Store; width: number; onPaint?: (ready: boolean) => void }) {
  const results = useApp(store, (s) => s.results);
  const spot = useApp(store, (s) => s.spot);
  const update = useApp(store, (s) => (s.spot ? s.updates.scenes[s.spot.scene] : undefined));
  const problems = useApp(store, (s) => s.problems);
  const { host, ready } = useLive(store);
  // Thumbnail frames share the renderer in VS Code. Let the live frame paint before starting them.
  useEffect(() => {
    if (!ready || !onPaint) return;
    let id = requestAnimationFrame(() => { id = requestAnimationFrame(() => onPaint(true)); });
    return () => {
      cancelAnimationFrame(id);
      onPaint(false);
    };
  }, [ready, onPaint]);
  const box = useRef<HTMLDivElement>(null);
  const here = problems.filter((p) => p.scene === spot?.scene && p.step === spot?.step);
  const stale = update?.phase === 'stale' || update?.phase === 'running';
  const missing = !!spot && !results[spot.scene];

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') store.stepBy(1);
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') store.stepBy(-1);
    else return;
    e.preventDefault();
  };

  return (
    <div
      className={`stg big${stale ? ' stale' : ''}`}
      style={{ width, aspectRatio: '16 / 9' }}
      tabIndex={0}
      role="group"
      aria-label={spot ? `Scene ${spot.scene}, step ${spot.step + 1}` : 'Stage'}
      onKeyDown={onKey}
      data-testid="stage"
      data-ready={ready || undefined}
      ref={box}
    >
      <div className="sc" ref={host} style={{ inset: 0 }} />
      {update?.phase === 'running' && <Progress update={update} store={store} />}
      {spot && (update || missing) && <UpdateChip store={store} scene={spot.scene} update={update} missing={missing} />}
      {here.length > 0 && <ProblemMarks store={store} problems={here} k={width / W} stage={box} />}
    </div>
  );
}

/** Re-renders every second while `on`, for elapsed times. */
export function useNow(on: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [on]);
  return now;
}

/** What a run costs and takes; null before any run or measured value says. */
function useEstimate(store: Store, way: 'patch' | 'redesign', model: string): { text: string; ms: number | null } | null {
  const runs = useApp(store, (s) => s.runs);
  const pricing = useApp(store, pricingOf);
  const e = estimate(runs, way, model);
  if (!e) return null;
  // `text` is "cost · time", the cost empty on a seat, which has no price per run.
  const t = estimateText(e, 1, pricing);
  return { text: pricing === 'included' ? ` · ${t}` : t, ms: (e.ms[0] + e.ms[1]) / 2 };
}

function Progress({ update, store }: { update: Extract<SceneUpdate, { phase: 'running' }>; store: Store }) {
  const now = useNow(true);
  const est = useEstimate(store, update.way, update.model);
  const p = est?.ms ? Math.min(0.95, (now - update.startedAt) / est.ms) : null;
  return p == null ? (
    <div className="prog" role="progressbar" aria-label="Updating" />
  ) : (
    <div className="prog fixed" role="progressbar" aria-label="Updating" aria-valuenow={Math.round(p * 100)} style={{ ['--p' as string]: `${p * 100}%` }} />
  );
}

const Ring = ({ f }: { f: number }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
    <circle cx="7" cy="7" r="5.5" fill="none" stroke="#3a4048" strokeWidth="2" />
    <circle cx="7" cy="7" r="5.5" fill="none" stroke="#3cc3d2" strokeWidth="2" strokeDasharray={`${(f * 34.6).toFixed(1)} 34.6`} transform="rotate(-90 7 7)" />
  </svg>
);

/** The update of the scene on stage: waiting to start, running, out of date, failed, or no design yet. */
export function UpdateChip({ store, scene, update, missing }: { store: Store; scene: string; update?: SceneUpdate; missing: boolean }) {
  const ref = useRef<HTMLButtonElement>(null);
  const open = useApp(store, (s) => s.details === scene);
  const model = useApp(store, (s) => s.settings.models.patch);
  const runModel = update?.phase === 'running' ? update.model : model;
  const way = update?.phase === 'running' ? update.way : 'patch';
  const est = useEstimate(store, way, runModel);
  // A seat has no price per run, so a run shows its time and nothing about money.
  const cost = est?.text.split(' · ')[0] || null;
  const now = useNow(update?.phase === 'running' || (update?.phase === 'stale' && update.due != null));
  const name = runModel ? modelName(runModel) : '';
  let body: React.ReactNode;
  if (update?.phase === 'stale' && update.due != null) {
    // `now` ticks once a second; the countdown reads the clock itself so it never shows more than is left.
    const left = Math.max(0, update.due - Math.max(now, Date.now()));
    body = (
      <>
        <Ring f={1 - left / 2000} />
        Patch in {Math.ceil(left / 1000)} s<span className="sep" />
        <span className="est">{[name, cost, est?.ms ? est.text.split(' · ')[1] : null].filter(Boolean).join(' · ')}</span>
      </>
    );
  } else if (update?.phase === 'running') {
    body = (
      <>
        <LoaderCircle size={12} className="spin acc" aria-hidden />
        {way === 'redesign' ? 'Redesign' : 'Patch'}
        <span className="est">{duration(now - update.startedAt)}{est?.ms ? ` of ${est.text.split(' · ')[1]}` : ''}</span>
        <span className="sep" />
        <span className="est">{[name, cost].filter(Boolean).join(' · ')}</span>
        {update.restarted && (
          <>
            <span className="sep" />
            <span className="tag"><RotateCcw size={12} aria-hidden />Restarted</span>
          </>
        )}
      </>
    );
  } else if (update?.phase === 'failed') {
    body = (
      <>
        <CircleX size={12} aria-hidden className="errc" />
        <span className="msg">{update.message}</span>
      </>
    );
  } else if (update?.phase === 'stale') {
    body = (
      <>
        <CircleDashed size={12} aria-label="Out of date" />
      </>
    );
  } else if (missing) {
    body = (
      <>
        <CircleDashed size={12} aria-label="No design yet" />
      </>
    );
  } else return null;
  const cancellable = update?.phase === 'running' || (update?.phase === 'stale' && update.due != null);
  return (
    <>
      <span className={`stchip${update?.phase === 'failed' ? ' failed' : ''}`} data-testid="update-chip">
        <Button ref={ref} className="stchip-open" onPress={() => store.openDetails(open ? null : scene)} aria-label="Update details">
          {body}
        </Button>
        {cancellable && (
          <Button className="x" onPress={() => store.cancel(scene)} aria-label="Cancel this update">
            <X size={12} aria-hidden />
          </Button>
        )}
      </span>
      <Popover triggerRef={ref} isOpen={open} onOpenChange={(o) => !o && store.openDetails(null)} placement="bottom start" className="pop details">
        <Dialog aria-label="Update details">
          <UpdateDetails store={store} scene={scene} update={update} model={runModel} est={est?.text ?? null} />
        </Dialog>
      </Popover>
    </>
  );
}

function UpdateDetails({ store, scene, update, model, est }: { store: Store; scene: string; update?: SceneUpdate; model: string; est: string | null }) {
  const now = useNow(update?.phase === 'running');
  const canRun = useCanRun(store);
  return (
    <div className="det">
      <dl>
        <dt>Way</dt>
        <dd>{update?.phase === 'running' && update.way === 'redesign' ? 'Redesign' : 'Patch'}</dd>
        <dt>Model</dt>
        <dd>{model ? modelName(model) : 'none set'}</dd>
        <dt>Estimate</dt>
        <dd className={est ? '' : 'none'}>{est ?? 'no estimate yet'}</dd>
        {update?.phase === 'running' && (
          <>
            <dt>Elapsed</dt>
            <dd>{duration(now - update.startedAt)}</dd>
          </>
        )}
        {update?.phase === 'failed' && (
          <>
            <dt>Answer</dt>
            <dd className="errc">{update.message}</dd>
          </>
        )}
      </dl>
      <div className="row">
        {update?.phase === 'running' || (update?.phase === 'stale' && update.due != null) ? (
          <Button className="btn" onPress={() => store.cancel(scene)}>
            <X size={14} aria-hidden />
            Cancel
          </Button>
        ) : (
          <Button className="btn pri" isDisabled={!canRun} onPress={() => store.updateNow([scene])}>
            Update
          </Button>
        )}
      </div>
    </div>
  );
}

/** Problems drawn where they are on the stage, each opening its popover. */
function ProblemMarks({ store, problems, k, stage }: { store: Store; problems: Problem[]; k: number; stage: React.RefObject<HTMLDivElement | null> }) {
  const open = useApp(store, (s) => s.problem);
  const hover = useApp(store, (s) => s.hover);
  return (
    <div className="ov">
      {problems.map((p) => (
        <Mark key={p.id} store={store} p={p} k={k} open={open === p.id} lit={hover === p.id} stage={stage} />
      ))}
    </div>
  );
}

function Mark({ store, p, k, open, lit, stage }: { store: Store; p: Problem; k: number; open: boolean; lit: boolean; stage: React.RefObject<HTMLDivElement | null> }) {
  const ref = useRef<HTMLButtonElement>(null);
  // The popover hangs under the marked area, so the mark stays visible beside it.
  const area = useRef<HTMLDivElement>(null);
  const { x, y, w, h } = p.rect;
  const ring = p.kind === 'foreign';
  const r = ring ? (Math.max(w, h) * k) / 2 + 9 : 0;
  const cx = (x + w / 2) * k;
  const cy = (y + h / 2) * k;
  const hoverOn = () => store.hoverProblem(p.id);
  const hoverOff = () => store.hoverProblem(null);
  return (
    <>
      {ring ? (
        <div ref={area} className={`oring${lit ? ' lit' : ''}`} style={{ left: cx - r, top: cy - r, width: r * 2, height: r * 2 }} />
      ) : (
        <>
          <div ref={area} className={`obox${lit ? ' lit' : ''}`} style={{ left: x * k - 4, top: y * k - 4, width: w * k + 4, height: h * k + 8 }} />
          {p.kind === 'cut' && <div className="oedge" style={{ left: W * k - 4, top: y * k - 8, height: h * k + 16 }} />}
        </>
      )}
      <Button
        ref={ref}
        className="otag"
        // A ring's tag sits left of it where its words fit (about 7 px a letter at 12 px), else right, so it stays on the stage.
        style={ring ? (cx - r - 8 >= p.title.length * 7 + 30 ? { right: W * k - (cx - r) + 8, top: cy - 11 } : { left: cx + r + 8, top: cy - 11 }) : { left: Math.max(0, x * k - 4), top: Math.max(0, y * k - 30) }}
        onPress={() => store.openProblem(open ? null : p.id)}
        onHoverStart={hoverOn}
        onHoverEnd={hoverOff}
        data-problem={p.id}
      >
        <TriangleAlert size={13} aria-hidden />
        {p.title}
      </Button>
      {/* Kept inside the stage: below the mark where it fits, else above it. */}
      <Popover
        triggerRef={area}
        isOpen={open}
        onOpenChange={(o) => !o && store.openProblem(null)}
        placement="bottom end"
        className="pop"
        offset={6}
        containerPadding={4}
        boundaryElement={stage.current ?? undefined}
      >
        <Dialog aria-label={p.title}>
          <ProblemDetails store={store} p={p} />
        </Dialog>
      </Popover>
    </>
  );
}

function ProblemDetails({ store, p }: { store: Store; p: Problem }) {
  const line = useApp(store, (s) => {
    const sc = s.good.scenes.find((x) => x.id === p.scene);
    const el = p.element ? sc?.elements.find((e) => e.id === p.element) : null;
    return (el ?? sc)?.range.endLine ?? null;
  });
  const canRun = useCanRun(store);
  const L = p.letters;
  return (
    <div>
      <h4>
        <TriangleAlert size={14} aria-hidden />
        {p.kind === 'cut' ? 'Cut off at the right edge' : p.title}
      </h4>
      {L && (
        <>
          <div className="w">
            {L.text.slice(0, L.shown)}
            <s>{L.text.slice(L.shown)}</s>
          </div>
          <div className="bar2">
            <i style={{ width: `${(100 * L.shown) / L.text.length}%` }} />
          </div>
        </>
      )}
      <div className="lg">
        {L ? <span>{L.shown} of {L.text.length} letters visible</span> : <span>{p.kind === 'foreign' ? 'drawn on the stage' : ''}</span>}
        {line != null && (
          <Button className="lnk" onPress={() => jumpToLine(store, line)}>
            line {line}
          </Button>
        )}
      </div>
      <div className="row">
        <Button className="btn pri" isDisabled={!canRun} onPress={() => store.updateNow([p.scene], 'redesign')}>
          <RotateCcw size={14} aria-hidden />
          Redesign scene
        </Button>
        <Button className="btn ghost" onPress={() => store.ignoreProblem(p.id)}>
          Ignore
        </Button>
      </div>
    </div>
  );
}

function jumpToLine(store: Store, line: number) {
  const src = store.get().source;
  const at = src.split('\n').slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0);
  store.openProblem(null);
  store.editor?.moveCursor(at);
  store.editor?.focus();
}

