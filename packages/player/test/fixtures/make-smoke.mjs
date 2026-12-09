// Copies generated scenes of the bench smoke tier (proto/pipeline/results/smoke) into fixtures the tests play, each
// with a model built from the prototype's extracted structure and words, whose element ids the generated code uses.
// node make-smoke.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const proto = join(here, '../../../../proto/pipeline');
const data = JSON.parse(readFileSync(join(proto, 'data/smoke.json'), 'utf8'));

const PICKS = [
  'c-tools-all/claude-opus-5-5/prod-pi',
  'c-tools-all/claude-opus-5-5/sci-entropie',
  'c-tools-all/claude-opus-5-5/eng-kabel',
  'c-tools-all/claude-opus-5-5/pol-schengen-vertrag',
  'c-tools-all/claude-opus-5-5/pol-schengen-heute',
  'c-tools-all/claude-haiku-5-5/eng-kabel',
  'c-tools-all/claude-sonnet-5-5/fin-zins-code',
  'c/claude-sonnet-5-5/sci-entropie',
  'c-tools/claude-sonnet-5-5/prod-pi',
  'c/gemini-3-flash/teach-spickzettel',
];

const text = (lines) => lines.flatMap((l, i) => (i ? [{ t: 'br' }, { t: 'text', v: l }] : [{ t: 'text', v: l }]));

function element(sc, e) {
  const lines = data.words[sc.id][e.id] ?? [];
  const plain = lines.join('\n');
  let kind = e.kind;
  let inline;
  if (kind === 'heading') {
    kind = 'text';
    inline = [{ t: 'heading', level: 1, c: text(lines) }];
  } else if (kind === 'list') {
    kind = 'text';
    inline = lines.map((l) => ({ t: 'listItem', c: [{ t: 'text', v: l }] }));
  } else if (kind === 'code') inline = [{ t: 'text', v: plain }];
  else inline = text(lines);
  const out = { id: e.id, label: e.id, kind, parent: null, state: e.state == null ? null : e.state + 1, look: e.look ?? null, words: { plain, inline }, lang: null, range: null };
  if (e.columns) out.columns = e.columns;
  return out;
}

function scene(id) {
  const sc = data.structure.scenes.find((s) => s.id === id);
  return { id, label: id, look: sc.look ?? null, lang: sc.context?.lang ?? null, chapter: null, states: sc.states.length, words: null, elements: sc.elements.map((e) => element(sc, e)), range: null };
}

for (const pick of PICKS) {
  const [variant, model, id] = pick.split('/');
  const run = JSON.parse(readFileSync(join(proto, 'results/smoke', variant, model, `${id}-r1.json`), 'utf8')).run;
  const doc = { version: 1, look: null, lang: scene(id).lang, chapters: [], scenes: [scene(id)], carried: [], nextScene: 1, diagnostics: [] };
  writeFileSync(join(here, 'smoke', `${variant}--${model}--${id}.json`), JSON.stringify({ source: pick, doc, result: run.out }) + '\n');
}
