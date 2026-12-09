// The render tool of the c-tools agent, run as `node render.mjs` in its working
// directory: renders out.json with the real words in headless Chromium, writes
// shots/step-<k>.png and prints the measured facts. At most 5 renders per run.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
import { measureRun } from './run-scene.mjs';
import { contract } from './checks.mjs';

const MAX = 5;
const here = dirname(fileURLToPath(import.meta.url));
const cwd = process.cwd();
const countFile = join(cwd, '.renders');
const done = existsSync(countFile) ? Number(readFileSync(countFile, 'utf8')) : 0;
if (done >= MAX) {
  console.log(JSON.stringify({ refused: `all ${MAX} renders used; finish with what you have` }));
  process.exit(0);
}
writeFileSync(countFile, String(done + 1));

const scene = JSON.parse(readFileSync(join(cwd, 'scene.json'), 'utf8'));
const src = JSON.parse(readFileSync(join(here, '..', 'data/source.json'), 'utf8'));
let out;
try {
  out = JSON.parse(readFileSync(join(cwd, 'out.json'), 'utf8'));
} catch (e) {
  console.log(JSON.stringify({ error: 'out.json unreadable: ' + e.message, rendersLeft: MAX - done - 1 }));
  process.exit(0);
}
const exe = process.env.CHROME || execFileSync('sh', ['-c', 'command -v chromium'], { encoding: 'utf8' }).trim();
const browser = await chromium.launch({ executablePath: exe });
const res = await measureRun(browser, { scene, words: src.words, out, mode: 'contract' }, {});
await browser.close();
mkdirSync(join(cwd, 'shots'), { recursive: true });
res.shots.forEach((b, k) => writeFileSync(join(cwd, 'shots', `step-${k}.png`), b));
const c = contract(res, scene);
const r = (x) => Math.round(x);
console.log(
  JSON.stringify(
    {
      rendersLeft: MAX - done - 1,
      steps: res.steps.length,
      shots: res.steps.map((_, k) => `shots/step-${k}.png`),
      perStep: res.steps.map((s, k) => ({
        step: k,
        elements: Object.fromEntries(
          Object.entries(s.snap.elements).map(([id, e]) => [id, e.missing ? 'missing' : { visible: Math.round(e.visibleFrac * 100) / 100, box: e.box && [r(e.box.x), r(e.box.y), r(e.box.w), r(e.box.h)], lineBoxes: e.lines.map((l) => l.box && [r(l.box.x), r(l.box.y), r(l.box.w), r(l.box.h)]) }]),
        ),
        clipped: s.snap.clipped.slice(0, 10),
        overlaps: s.snap.overlaps,
        foreignText: s.snap.foreignText,
        crooked: Object.fromEntries(Object.entries(s.snap.crooked).filter(([, k]) => k).map(([id, k]) => [id, { angleSdDeg: Math.round(k.angleSd * 10) / 10, heightSdEm: Math.round(k.heightSd * 100) / 100, distinctNeighbours: Math.round(k.neighbourFrac * 100) / 100, pass: k.pass }])),
      })),
      crookedThreshold: { angleSdDeg: 10, heightSdEm: 0.12, distinctNeighbours: 0.6 },
      missingIds: c.missing,
      scriptErrors: c.errors,
      steppingBackWorks: c.stepping,
    },
    null,
    1,
  ),
);
