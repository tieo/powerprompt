// What was spent, split by scene, by kind of update and by model, from the runs of a talk.
import type { Run } from './estimates';

export type Kind = 'swap' | 'patch' | 'redesign';
export const KINDS: Kind[] = ['swap', 'patch', 'redesign'];

export interface SpendSplit {
  total: number;
  runs: number;
  /** Runs whose model has no known price; their cost is in no total. */
  unknown: number;
  /** Runs a seat paid for (Copilot in VS Code); they cost nothing on top. */
  included: number;
  byScene: Record<string, number>;
  byKind: Record<Kind, { usd: number; runs: number }>;
  byModel: Record<string, Record<Kind, number>>;
}

export function split(runs: Run[], scenes: string[]): SpendSplit {
  const out: SpendSplit = {
    total: 0,
    runs: runs.length,
    unknown: 0,
    included: 0,
    byScene: Object.fromEntries(scenes.map((s) => [s, 0])),
    byKind: { swap: { usd: 0, runs: 0 }, patch: { usd: 0, runs: 0 }, redesign: { usd: 0, runs: 0 } },
    byModel: {},
  };
  for (const r of runs) {
    out.byKind[r.way].runs++;
    if (r.included) out.included++;
    if (r.costUsd == null) {
      out.unknown++;
      continue;
    }
    out.total += r.costUsd;
    out.byKind[r.way].usd += r.costUsd;
    if (r.scene in out.byScene) out.byScene[r.scene] += r.costUsd;
    if (r.model) {
      const m = (out.byModel[r.model] ??= { swap: 0, patch: 0, redesign: 0 });
      m[r.way] += r.costUsd;
    }
  }
  return out;
}
