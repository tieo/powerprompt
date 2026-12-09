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
const done = existsSync(countFile) ? Number(readFileSync(countFile, 'utf8')) - (process.env.PP_RENDERS_DONE ? 1 : 0) : 0;
if (done >= MAX) {
  console.log(JSON.stringify({ refused: `all ${MAX} renders used; finish with what you have` }));
  process.exit(0);
}
if (!process.env.PP_RENDERS_DONE) writeFileSync(countFile, String(done + 1));

// With PP_RENDER_HOST set, the render runs on that host through remote-run (on a copy of
// this checkout, the agent's out.json included) and its screenshots come back here.
if (process.env.PP_RENDER_HOST) {
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync('remote-run', ['--host', process.env.PP_RENDER_HOST, '--back', 'shots', '--', 'bash', '-c', 'nix shell nixpkgs#chromium nixpkgs#nodejs -c env PP_RENDER_HOST= PP_RENDERS_DONE=1 node render.mjs'], { stdio: ['ignore', 'inherit', 'pipe'], encoding: 'utf8' });
  if (r.status !== 0) console.log(JSON.stringify({ error: 'render host failed', detail: String(r.stderr || '').split('\n').filter((l) => !/^copying|^remote-run:|nix\/store|Git tree|flake/.test(l)).slice(-5).join(' '), rendersLeft: MAX - done - 1 }));
  process.exit(0);
}

const { scene: sceneOf, words } = await import('../data.mjs');
const scene = sceneOf(process.env.PP_SCENE || JSON.parse(readFileSync(join(cwd, 'scene.json'), 'utf8')).id);
let out;
try {
  out = JSON.parse(readFileSync(join(cwd, 'out.json'), 'utf8'));
} catch (e) {
  console.log(JSON.stringify({ error: 'out.json unreadable: ' + e.message, rendersLeft: MAX - done - 1 }));
  process.exit(0);
}
const exe = process.env.CHROME || execFileSync('sh', ['-c', 'command -v chromium'], { encoding: 'utf8' }).trim();
const browser = await chromium.launch({ executablePath: exe });
const res = await measureRun(browser, { scene, words: words(scene.id), out, mode: 'contract' }, {});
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
