// A talk as files: <name>.typ beside a .powerprompt folder holding one JSON per scene version and the runs that
// cost money. The same layout is a folder on disk, a zip, and a record in IndexedDB.
import type { SceneResult } from '@powerprompt/player';
import type { Run } from '../model/estimates';
import type { RulesFed } from '../model/generate';

export interface Version {
  result: SceneResult;
  model: string;
  way: 'patch' | 'redesign';
  costUsd: number | null;
  /** Paid by a seat (Copilot in VS Code): no per-call price, `costUsd` is 0. */
  included?: boolean;
  ms: number;
  /** ISO time it was made. */
  at: string;
  /** The critic's overall score of the result, where a critic saw it. */
  score?: number;
  /** What it was made for ("scene look", "First design"). */
  why?: string;
  /** Which rule tiers the model was told. */
  fed?: RulesFed;
  /** The version it restores, by 0-based index, when it is a restore. */
  restores?: number;
}

export interface StoredTalk {
  name: string;
  source: string;
  /** Per scene, oldest first; the last is the current result. */
  versions: Record<string, Version[]>;
  runs: Run[];
}

export type Files = Record<string, string>;

const DIR = '.powerprompt';

export function toFiles(t: StoredTalk): Files {
  const out: Files = { [`${t.name}.typ`]: t.source, [`${DIR}/runs.json`]: JSON.stringify(t.runs) };
  for (const [scene, vs] of Object.entries(t.versions))
    vs.forEach((v, i) => (out[`${DIR}/scenes/${encodeURIComponent(scene)}/${String(i + 1).padStart(4, '0')}.json`] = JSON.stringify(v)));
  return out;
}

/** Reads the layout back; a folder without exactly one .typ at its top is not a talk. */
export function fromFiles(files: Files): StoredTalk {
  const typ = Object.keys(files).filter((p) => !p.includes('/') && p.toLowerCase().endsWith('.typ'));
  if (typ.length !== 1) throw new Error(typ.length ? `more than one .typ file: ${typ.join(', ')}` : 'no .typ file');
  const versions: Record<string, Version[]> = {};
  for (const p of Object.keys(files).sort()) {
    const m = p.match(/^\.powerprompt\/scenes\/([^/]+)\/\d+\.json$/);
    if (!m) continue;
    (versions[decodeURIComponent(m[1])] ??= []).push(JSON.parse(files[p]) as Version);
  }
  const runs = files[`${DIR}/runs.json`] ? (JSON.parse(files[`${DIR}/runs.json`]) as Run[]) : [];
  return { name: typ[0].replace(/\.typ$/i, ''), source: files[typ[0]], versions, runs };
}

export const currentResults = (t: Pick<StoredTalk, 'versions'>): Record<string, SceneResult> =>
  Object.fromEntries(Object.entries(t.versions).filter(([, v]) => v.length).map(([s, v]) => [s, v[v.length - 1].result]));
