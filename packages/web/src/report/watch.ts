// The app's steps as breadcrumbs, read from the store's changes: nothing in the store knows about reporting.
import type { AppState, Store } from '../app/store';
import { reporter } from './report';
import { snapshotOf } from './state';

/** Ties the reporter to a store: every event carries its state, and its changes become steps. */
export function watch(store: Store) {
  reporter.snapshot = () => snapshotOf(store);
  reporter.where = () => {
    const s = store.get();
    return { screen: s.screen, overlay: s.overlay ?? 'none' };
  };
  let prev = store.get();
  // The first step: where the page started, so a report shows what came before its own steps.
  reporter.trail.add({
    category: 'load',
    message: `${prev.screen} ${prev.spot?.scene ?? '-'} ${prev.spot?.step ?? '-'}`,
    data: { page: location.pathname + location.search, window: `${innerWidth}x${innerHeight}`, dpr: devicePixelRatio, length: prev.source.length, line: lineAt(prev.source, prev.cursor), scenes: prev.good.scenes.length },
  });
  return store.subscribe(() => {
    const s = store.get();
    if (s !== prev) steps(prev, s);
    prev = s;
  });
}

const lineAt = (src: string, at: number) => src.slice(0, at).split('\n').length;

function steps(a: AppState, b: AppState) {
  const t = reporter.trail;
  if (a.source !== b.source)
    t.merge({ category: 'edit', message: 'edit', data: { length: b.source.length, delta: b.source.length - a.source.length, line: lineAt(b.source, b.cursor) } }, 2000);
  if (a.spot?.scene !== b.spot?.scene || a.spot?.step !== b.spot?.step) {
    const scene = a.spot?.scene !== b.spot?.scene;
    t.add({ category: scene ? 'stage.move' : 'stage.step', message: `${b.spot?.scene ?? '-'} ${b.spot?.step ?? '-'}`, data: { scene: b.spot?.scene ?? null, step: b.spot?.step ?? null, line: lineAt(b.source, b.cursor) } });
  }
  if (a.screen !== b.screen) t.add({ category: 'screen', message: b.screen });
  if (a.overlay !== b.overlay) t.add({ category: 'overlay', message: b.overlay ?? 'closed' });
  if (a.updates !== b.updates) {
    const phases = (u: AppState['updates']) => {
      const n: Record<string, number> = {};
      for (const x of Object.values(u.scenes)) n[x.phase] = (n[x.phase] ?? 0) + 1;
      return JSON.stringify(n);
    };
    const pa = phases(a.updates);
    const pb = phases(b.updates);
    if (pa !== pb || a.updates.cause !== b.updates.cause) t.add({ category: 'updates', message: b.updates.cause ?? 'idle', data: JSON.parse(pb) });
  }
  if (a.link?.phase !== b.link?.phase || a.link?.failure !== b.link?.failure)
    t.add({ category: 'sync', message: b.link ? b.link.phase : 'unlinked', data: b.link?.failure ? { failure: b.link.failure } : undefined });
  if (a.problems.length !== b.problems.length) t.add({ category: 'problems', message: String(b.problems.length) });
  if (a.storageError !== b.storageError && b.storageError) t.add({ category: 'storage', message: b.storageError, level: 'error' });
}
