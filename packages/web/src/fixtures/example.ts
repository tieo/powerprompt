// The measured talk as a stored talk: each scene's generated result as its first version, and the runs of the
// measured edits, which the estimates read.
import type { Run } from '../model/estimates';
import type { StoredTalk, Version } from '../storage/files';
import clocks from './clocks.json';

const meta = clocks.meta as Record<string, { model: string; wallMs: number; costUsd: number; criticScores: number[] }>;

export const EXAMPLE: StoredTalk = {
  name: clocks.talk,
  source: clocks.source,
  versions: Object.fromEntries(
    Object.entries(clocks.results).map(([id, result]) => [
      id,
      [{ result, model: meta[id].model, way: 'redesign', costUsd: meta[id].costUsd, ms: meta[id].wallMs, at: '2026-12-01T00:00:00Z', score: meta[id].criticScores.at(-1), why: 'First design' } satisfies Version],
    ]),
  ),
  runs: [
    ...Object.entries(meta).map(([scene, m]): Run => ({ scene, way: 'redesign', model: m.model, costUsd: m.costUsd, ms: m.wallMs })),
    // An edit's cost and time are shared by the scenes it patched.
    ...clocks.editHistory.flatMap((e) => {
      const patched = Object.entries(e.scenes).filter(([, p]) => (p as { path: string }).path === 'patch');
      return patched.map(([scene]): Run => ({ scene, way: 'patch', model: 'claude-haiku-5-5', costUsd: e.costUsd / patched.length, ms: e.ms / patched.length }));
    }),
  ],
};

/** The example as a reader opens it: without the leading // lines that tag it for the measurement runs (tier, sources,
 *  tags). EXAMPLE keeps them, line for line, for the tests that address its source by line. */
export const EXAMPLE_TALK: StoredTalk = { ...EXAMPLE, source: EXAMPLE.source.replace(/^(\/\/[^\n]*\n([ \t]+[^\n]*\n)*)+\n*/, '') };
