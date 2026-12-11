// The update of each scene that needs a model, as one function of state and event: an edit marks scenes out of
// date and schedules their run 2 s after typing stops (while automatic updates are on, under the daily limit and
// with an endpoint), typing again in a running scene cancels its run, and a run ends done or failed. The caller
// carries out what a step returns: runs to start and runs to abort.

export type Way = 'patch' | 'redesign';

export type SceneUpdate =
  /** Needs a model. `due`: when its run starts by itself; null: it waits for Update. */
  | { phase: 'stale'; due: number | null; restarted?: boolean; why?: string }
  | { phase: 'running'; way: Way; model: string; startedAt: number; restarted?: boolean }
  /** The run failed; the scene keeps its last good result. `message` is the endpoint's own. */
  | { phase: 'failed'; message: string; at: number }
  | { phase: 'done'; at: number };

export interface Updates {
  scenes: Record<string, SceneUpdate>;
  /** What started the current round of updates, for the top bar; null when nothing is pending. */
  cause: string | null;
}

export interface Policy {
  auto: boolean;
  underLimit: boolean;
  /** An endpoint is set and a generator is wired in. */
  canGenerate: boolean;
  delayMs: number;
  /** The model for patches, and for redesigns asked for by hand. */
  model: string;
  redesignModel: string;
  /** Whether a scene has a design to patch; one without gets its first design as a redesign. Absent: every scene has. */
  designed?: (id: string) => boolean;
}

/** A patch of a scene without a design is its first design: a redesign on the redesign model. */
const wayFor = (id: string, way: Way, model: string, p: Policy): { way: Way; model: string } =>
  way === 'patch' && p.designed?.(id) === false ? { way: 'redesign', model: p.redesignModel } : { way, model };

export type UpdateEvent =
  | { type: 'edited'; stale: string[]; cause: string; now: number; why?: Record<string, string> }
  | { type: 'tick'; now: number }
  | { type: 'update-now'; ids: string[]; now: number; way?: Way; model?: string; resume?: boolean }
  | { type: 'cancel'; id: string }
  | { type: 'finished'; id: string; now: number }
  | { type: 'failed'; id: string; message: string; now: number }
  | { type: 'removed'; ids: string[] };

export interface Step {
  state: Updates;
  start: { id: string; way: Way; model: string }[];
  abort: string[];
}

export const idle: Updates = { scenes: {}, cause: null };

const canRun = (p: Policy) => p.auto && p.underLimit && p.canGenerate;

export function step(s: Updates, e: UpdateEvent, p: Policy): Step {
  const scenes = { ...s.scenes };
  const start: Step['start'] = [];
  const abort: string[] = [];
  switch (e.type) {
    case 'edited': {
      // A finished round is over once the next edit comes.
      for (const [id, u] of Object.entries(scenes)) if (u.phase === 'done') delete scenes[id];
      const due = canRun(p) ? e.now + p.delayMs : null;
      for (const id of e.stale) {
        const u = scenes[id];
        if (u?.phase === 'running') abort.push(id);
        scenes[id] = { phase: 'stale', due, restarted: u?.phase === 'running' || (u?.phase === 'stale' && u.restarted), why: e.why?.[id] ?? (u?.phase === 'stale' ? u.why : undefined) };
      }
      // Typing anywhere holds back every scheduled run until it stops.
      for (const [id, u] of Object.entries(scenes)) if (u.phase === 'stale' && u.due != null) scenes[id] = { ...u, due };
      const cause = e.stale.length ? e.cause : s.cause;
      return { state: { scenes, cause: Object.keys(scenes).length ? cause : null }, start, abort };
    }
    case 'tick': {
      if (!canRun(p)) return { state: s, start, abort };
      for (const [id, u] of Object.entries(scenes))
        if (u.phase === 'stale' && u.due != null && u.due <= e.now) {
          const w = wayFor(id, 'patch', p.model, p);
          scenes[id] = { phase: 'running', ...w, startedAt: e.now, restarted: u.restarted };
          start.push({ id, ...w });
        }
      return { state: start.length ? { ...s, scenes } : s, start, abort };
    }
    case 'update-now': {
      if (!p.canGenerate) return { state: s, start, abort };
      const way = e.way ?? 'patch';
      const model = e.model ?? (way === 'patch' ? p.model : p.redesignModel);
      for (const id of e.ids) {
        const u = scenes[id];
        // A patch runs on what is out of date or failed; a redesign on any scene not already running.
        // A resumed run (one a closed preview had going) runs again whatever the scene's state now.
        if (u?.phase === 'running' || (!e.resume && way === 'patch' && (!u || u.phase === 'done'))) continue;
        const w = wayFor(id, way, model, p);
        scenes[id] = { phase: 'running', ...w, startedAt: e.now };
        start.push({ id, ...w });
      }
      if (!s.cause && start.length) return { state: { scenes, cause: way === 'patch' ? 'Update' : 'Redesign' }, start, abort };
      return { state: { ...s, scenes }, start, abort };
    }
    case 'cancel': {
      const u = scenes[e.id];
      if (!u) return { state: s, start, abort };
      if (u.phase === 'running') abort.push(e.id);
      scenes[e.id] = { phase: 'stale', due: null };
      return { state: { ...s, scenes }, start, abort };
    }
    case 'finished':
    case 'failed': {
      // A run cancelled by an edit can still answer; only the run the state holds counts.
      if (scenes[e.id]?.phase !== 'running') return { state: s, start, abort };
      scenes[e.id] = e.type === 'finished' ? { phase: 'done', at: e.now } : { phase: 'failed', message: e.message, at: e.now };
      return { state: { ...s, scenes }, start, abort };
    }
    case 'removed': {
      for (const id of e.ids) {
        if (scenes[id]?.phase === 'running') abort.push(id);
        delete scenes[id];
      }
      return { state: { scenes, cause: Object.keys(scenes).length ? s.cause : null }, start, abort };
    }
  }
}

/** The scenes of the current round in talk order, for the top bar's segments. */
export function round(u: Updates, order: string[]) {
  const ids = order.filter((id) => u.scenes[id]);
  const done = ids.filter((id) => u.scenes[id].phase === 'done').length;
  const busy = ids.some((id) => {
    const x = u.scenes[id];
    return x.phase === 'running' || (x.phase === 'stale' && x.due != null);
  });
  return { ids, done, busy };
}
