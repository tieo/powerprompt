// The states the workspace shows while scenes update, fail or have problems, as data. Generation and the checks
// that produce them come later; until then these fixtures drive the same components, in the playground, in tests
// and in the app with ?fixture=<name>[,<name>].
import type { SceneResult } from '@powerprompt/player';
import type { Updates } from '../model/updates';
import type { Version } from '../storage/files';
import clocks from './clocks.json';

export interface Problem {
  id: string;
  scene: string;
  step: number;
  kind: 'cut' | 'missing' | 'foreign' | 'look';
  /** What is wrong, in a few words ("Cut off"). */
  title: string;
  /** The parser element it belongs to; without one it is marked on the scene's first line. */
  element?: string;
  /** Where it is on the stage, in stage pixels (1280 by 720). */
  rect: { x: number; y: number; w: number; h: number };
  /** For a cut off text: how much of it shows. */
  letters?: { text: string; shown: number };
}

export interface Fixture {
  updates?: Updates;
  problems?: Problem[];
  /** Results that replace the measured ones (the problem fixture's gps). */
  results?: Record<string, Partial<SceneResult>>;
  spendUsd?: number;
  /** A new empty talk without an endpoint. */
  fresh?: boolean;
  /** Extra source appended to the talk, for the very full fixture. */
  extraSource?: string;
  talkName?: string;
  /** The 1-based line the cursor starts on. */
  cursorLine?: number;
  /** Versions before the measured one, per scene (the measured result stays current). */
  versions?: Record<string, Version[]>;
}

const t0 = 1_000_000;
/** The clock fixtures measure from; the app maps it to its own start time. */
export const FIXTURE_NOW = t0 + 6_000;

const gps = clocks.results.gps;
const CUT_TEXT = 'Uncorrected, GPS would drift about 10 km a day.';

export const FIXTURES: Record<string, Fixture> = {
  working: {
    updates: {
      cause: 'Chapter 3 look',
      scenes: {
        truetime: { phase: 'done', at: t0 + 4_000 },
        ntp: { phase: 'running', way: 'patch', model: 'claude-haiku-5-5', startedAt: t0 },
        'leap-end': { phase: 'running', way: 'patch', model: 'claude-haiku-5-5', startedAt: t0 + 2_000 },
      },
    },
  },
  problem: {
    cursorLine: 42,
    results: {
      gps: {
        // The net arrow's caption moved past the right edge, and a stray "-7" drawn under the arrows.
        css: gps.css + '\n#clocks-gps-e4{left:905px;top:470px}',
        html: gps.html.replace('</g>', '<text x="490" y="690" text-anchor="middle" class="num">-7</text></g>'),
      },
    },
    problems: [
      {
        id: 'gps-cut',
        scene: 'gps',
        step: 1,
        kind: 'cut',
        title: 'Cut off',
        element: 'gps/t1',
        rect: { x: 905, y: 472, w: 375, h: 30 },
        letters: { text: CUT_TEXT, shown: 33 },
      },
      {
        id: 'gps-foreign',
        scene: 'gps',
        step: 1,
        kind: 'foreign',
        title: '“-7” not in the source',
        rect: { x: 478, y: 668, w: 24, h: 28 },
      },
    ],
  },
  failed: {
    updates: {
      cause: 'Chapter 2 look',
      scenes: { smear: { phase: 'failed', message: '429 Too Many Requests: rate limit reached for requests', at: t0 } },
    },
  },
  limit: {
    spendUsd: 0.5,
    cursorLine: 149,
    updates: {
      cause: 'Scene look',
      scenes: { truetime: { phase: 'stale', due: null, why: 'scene look' }, gps: { phase: 'stale', due: null, why: 'element look' } },
    },
  },
  fresh: { fresh: true },
};

// A talk longer than any real one so far: every scene again under new labels (none of them has a result yet), a
// scene with nine steps and a long name, and every state at once.
const again = clocks.source.slice(clocks.source.indexOf('#chapter(')).replace(/<([a-z][\w-]*)>/g, '<$1-again>');
const nine = Array.from({ length: 9 }, (_, i) => `    #state[Step ${i + 1} of a scene with many steps]`).join('\n');
FIXTURES.full = {
  ...FIXTURES.working,
  ...FIXTURES.problem,
  updates: {
    cause: 'Chapter 3 look',
    scenes: { ...FIXTURES.working.updates!.scenes, ...FIXTURES.failed.updates!.scenes, ...FIXTURES.limit.updates!.scenes },
  },
  talkName: 'clocks, the long version for the conference keynote in the big hall',
  extraSource: `\n${again}\n#scene(look: "a scene with many steps")[\n${nine}\n] <a-scene-with-a-really-long-name-that-goes-on-and-on>\n`,
};

/** The fixtures named in ?fixture=a,b merged left to right. */
export function fixtureOf(names: string[]): Fixture {
  const out: Fixture = {};
  for (const n of names) {
    const f = FIXTURES[n];
    if (!f) continue;
    Object.assign(out, f, {
      updates: f.updates
        ? { cause: f.updates.cause ?? out.updates?.cause ?? null, scenes: { ...out.updates?.scenes, ...f.updates.scenes } }
        : out.updates,
      problems: [...(out.problems ?? []), ...(f.problems ?? [])],
      results: { ...out.results, ...f.results },
    });
  }
  return out;
}

// Versions of gps: two earlier patches from the measured edit history and runs of other models. The other models'
// results are the measured Haiku result restyled, with made-up scores and costs, to show the comparison.
const at = (d: number) => new Date(Date.UTC(2026, 10, d, 10)).toISOString();
const restyle = (css: string): Version['result'] => ({ ...gps, css: gps.css + '\n' + css });
FIXTURES.versions = {
  cursorLine: 42,
  versions: {
    gps: [
      { result: restyle('#gps{background:#ECE6D8}#gps .art{transform:translate(30px,10px)}'), model: 'claude-sonnet-5-5', way: 'redesign', costUsd: 0.61, ms: 131_000, at: at(2), score: 7.2, why: 'Redesign' },
      { result: restyle('#gps .art{transform:translateX(70px)}'), model: 'gemini-3-pro', way: 'redesign', costUsd: 0.38, ms: 98_000, at: at(3), score: 5.9, why: 'Redesign' },
      { result: restyle('#gps{filter:invert(1) hue-rotate(180deg)}'), model: 'claude-opus-5-5', way: 'redesign', costUsd: 1.84, ms: 221_000, at: at(4), score: 7.6, why: 'Redesign' },
      { result: restyle('#clocks-gps-e3{font-size:48px}'), model: 'claude-haiku-5-5', way: 'patch', costUsd: 0.003, ms: 9_637, at: at(5), score: 6.2, why: 'span look' },
    ],
  },
};
