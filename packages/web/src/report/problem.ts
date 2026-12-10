// Report a problem: the state, the last steps, a picture of the stage and the layout's boxes, sent at the click,
// with a note the user may add afterwards as feedback on that event.
import { useSyncExternalStore } from 'react';
import type { Player } from '@powerprompt/player';
import type { Store } from '../app/store';
import { players } from '../stage/PlayerFrame';
import { measured } from './checks';
import { reporter } from './report';

export type ProblemReport =
  | { phase: 'idle' }
  | { phase: 'sending' }
  | { phase: 'sent'; id: string; note: 'none' | 'sending' | 'sent' | { failed: string } }
  | { phase: 'failed'; message: string };

let state: ProblemReport = { phase: 'idle' };
const listeners = new Set<() => void>();
const set = (s: ProblemReport) => {
  state = s;
  for (const l of listeners) l();
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const useProblemReport = () => useSyncExternalStore(subscribe, () => state);

/** The player whose frame shows the most of the screen: the stage in the workspace, the current step in present. */
async function picture(): Promise<{ jpeg: string; box: { w: number; h: number } } | { failed: string } | null> {
  let best: { p: Player; area: number; w: number; h: number } | null = null;
  for (const [host, p] of players) {
    const r = host.getBoundingClientRect();
    const area = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
    if (host.isConnected && area > (best?.area ?? 0)) best = { p, area, w: Math.round(r.width), h: Math.round(r.height) };
  }
  if (!best) return null;
  try {
    // Half size at most 960 px wide keeps the event far under GlitchTip's limit.
    const scale = Math.min(0.5, 960 / Math.max(1, best.w));
    const jpeg = await Promise.race([best.p.capture(scale), new Promise<never>((_, no) => setTimeout(() => no(new Error('no picture within 3 s')), 3000))]);
    return { jpeg, box: { w: best.w, h: best.h } };
  } catch (e) {
    return { failed: String(e) };
  }
}

/** Sends the report now; the dialog follows its state. */
export async function reportProblem(store: Store) {
  set({ phase: 'sending' });
  // The numbers as the user saw them, before the dialog drew over the page.
  const numbers = measured(store);
  reporter.crumb({ category: 'report', message: 'Report a problem' });
  const pic = await picture();
  const id = reporter.capture({
    kind: 'manual',
    message: 'Report a problem',
    // Each report is an issue of its own, found by the id the dialog shows.
    fingerprint: ['manual', String(Date.now())],
    data: { ...numbers, picture: pic },
    level: 'info',
  });
  if (!id) {
    set({ phase: 'failed', message: reporter.status === 'off' ? 'Reporting is off on this deployment' : 'The report could not be made' });
    return;
  }
  try {
    await reporter.delivered(id);
    set({ phase: 'sent', id, note: 'none' });
  } catch (e) {
    set({ phase: 'failed', message: (e as Error).message ?? String(e) });
  }
}

export async function sendNote(note: string) {
  const s = state;
  if (s.phase !== 'sent' || !note.trim()) return;
  set({ ...s, note: 'sending' });
  try {
    await reporter.feedback(s.id, note.trim());
    set({ ...s, note: 'sent' });
  } catch (e) {
    set({ ...s, note: { failed: (e as Error).message ?? String(e) } });
  }
}

export const closeReport = () => set({ phase: 'idle' });
