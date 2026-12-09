// The data set every script works on: PP_DATA names data/<set>.json (from the extractor;
// default "source", the 4-scene source.typ; "smoke" is the bench smoke tier). Each set
// keeps its own runs, results, judge subjects and derived checks, so sets never mix.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = dirname(fileURLToPath(import.meta.url));
export const DATA = process.env.PP_DATA || 'source';
// PP_DATA_FILE reads the set from another file (the versions of a talk under edit).
export const src = JSON.parse(readFileSync(process.env.PP_DATA_FILE || join(root, 'data', `${DATA}.json`), 'utf8'));

// The text-edit check needs the same structure with other words: the set's own edited
// source where one exists, else every element's last line with one word added.
function edit(words) {
  const out = {};
  for (const [sid, els] of Object.entries(words)) {
    out[sid] = {};
    const ed = (lines) => lines.map((l, i) => (i === lines.length - 1 ? l + ' edit' : l));
    for (const [id, w] of Object.entries(els)) out[sid][id] = Array.isArray(w) ? ed(w) : { byState: Object.fromEntries(Object.entries(w.byState).map(([k, l]) => [k, ed(l)])) };
  }
  return { ...src, words: out };
}
const editedFile = join(root, 'data', `${DATA}-edited.json`);
export const edited = existsSync(editedFile) ? JSON.parse(readFileSync(editedFile, 'utf8')) : edit(src.words);

export const scenes = src.structure.scenes;
export const scene = (id) => scenes.find((s) => s.id === id);
export const words = (id) => src.words[id] || {};
export const runsDir = join(root, 'runs', DATA);
export const resultsDir = join(root, 'results', DATA);
export const subjectsDir = join(root, 'work/subjects', DATA);
export const deriveDir = join(root, 'work/derive', DATA);

// Every look that applies to a scene, outermost first, for the judge and the pages.
export function looksOf(sc) {
  const c = sc.context || {};
  return [
    c.talkLook && `talk: ${c.talkLook}`,
    c.chapterLook && `chapter: ${c.chapterLook}`,
    sc.look && `scene: ${sc.look}`,
    ...sc.states.map((s, i) => s.look && `state ${i + 1}: ${s.look}`),
    ...sc.elements.map((e) => e.look && `${e.id}: ${e.look}`),
  ].filter(Boolean);
}

// What a model sees of a scene: no file path, no words.
export const forModel = (sc) => ({ id: sc.id, look: sc.look, context: sc.context, states: sc.states, elements: sc.elements });
