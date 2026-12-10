// Turns the measured talk in mocks/web/data.json into the fixture the client, its playground and its tests run on:
// the source, and one player result per scene keyed by the parser's ids.
//
// The results in data.json were generated against an earlier element model: they name the scene root
// `#clocks-<scene>` and unlabeled word elements `clocks-<scene>-e<n>`, and a state body that holds a heading and a
// line is two elements there but one element (two lines) in the parser now. Each generated element is matched to the
// parser element whose words start with its words; it keeps its id, so its own CSS and JS still find it, and gets
// `data-pp`, which is what the player fills. An element whose words continue an earlier one stays in the markup empty.
//
//   node scripts/fixtures.mjs        (after node scripts/syntax.mjs)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const { parse } = await import(join(root, '.syntax/node.js'));
const data = JSON.parse(readFileSync(join(root, '../../mocks/web/data.json'), 'utf8'));

const doc = parse(data.source);
if (doc.diagnostics.length) throw new Error(`the talk does not parse: ${JSON.stringify(doc.diagnostics[0])}`);

const norm = (s) => s.replace(/\s+/g, ' ').trim();
const firstLine = (w) => norm(Array.isArray(w) ? w[0] ?? '' : Object.values(w.byState)[0][0] ?? '');
const oldId = (id) => `clocks-${id}`;

const results = {};
const meta = {};
for (const scene of doc.scenes) {
  const old = data.scenes.find((s) => s.id === oldId(scene.id));
  if (!old) throw new Error(`no generated result for ${scene.id}`);
  const g = old.generated;
  const words = scene.elements.filter((e) => e.kind !== 'notes' && e.words);
  const map = {};
  for (const e of old.elements) {
    const w0 = firstLine(old.words[e.id]);
    const hit = words.find((p) => norm(p.words.plain.split('\n')[0]) === w0);
    if (hit) map[e.id] = hit.id;
    else if (!words.some((p) => p.words.plain.split('\n').some((l) => norm(l) === w0)))
      throw new Error(`${scene.id}: no parser element holds "${w0}"`);
  }
  // The scene root keeps the parser's id; element ids such as clocks-gps-e1 are followed by "-" and stay.
  const rootRe = new RegExp(`${oldId(scene.id)}(?![\\w-])`, 'g');
  let html = g.html.replace(rootRe, scene.id);
  for (const [from, to] of Object.entries(map)) {
    if (from === to) continue;
    const attr = new RegExp(`id=(["'])${from}\\1`);
    if (attr.test(html)) html = html.replace(attr, (m) => `${m} data-pp="${to}"`);
    else html += `\n<div id="${from}" data-pp="${to}"></div>`;
  }
  results[scene.id] = {
    html,
    css: (g.css ?? '').replace(rootRe, scene.id),
    js: (g.js ?? '').replace(rootRe, scene.id),
    libs: g.libs ?? [],
  };
  meta[scene.id] = {
    model: g.model,
    wallMs: g.wallMs,
    costUsd: g.costUsd,
    renders: g.renders,
    criticScores: g.criticScores,
  };
}

const sceneId = (old) => old.replace(/^clocks-/, '');
const out = {
  talk: data.talk.replace(/\.typ$/, ''),
  source: data.source,
  results,
  meta,
  editHistory: data.editHistory.map((e) => ({
    ...e,
    scenes: Object.fromEntries(Object.entries(e.scenes).map(([k, v]) => [sceneId(k), v])),
  })),
  endpoint: data.endpoint,
  references: data.references,
};
mkdirSync(join(root, 'src/fixtures'), { recursive: true });
writeFileSync(join(root, 'src/fixtures/clocks.json'), JSON.stringify(out));
console.log(`${doc.scenes.length} scenes, ${Object.values(results).reduce((n, r) => n + r.html.length, 0)} bytes of markup`);
