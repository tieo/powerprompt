// The render tool of the c-tools agent, run as `node render.mjs` in its working
// directory: renders out.json with the real words in headless Chromium, writes
// shots/step-<k>.png and prints the measured facts. At most 5 renders per run.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, readdirSync } from 'node:fs';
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

// Screenshots of an earlier render with more steps must not stay behind.
if (!process.env.PP_RENDERS_DONE) rmSync(join(cwd, 'shots'), { recursive: true, force: true });

// With PP_CRITIC set (a judge model), every render ends with that model's critique of
// the screenshots: scores, overall, three fixes, and stop once overall reaches 8. It is
// a call of its own; the final scoring judge never sees it.
async function critique() {
  if (!process.env.PP_CRITIC) return;
  const { claudeJudge, CRITIC, CRITIC_SCHEMA } = await import('../judge/judge.mjs');
  const { scene: sceneOf, looksOf } = await import('../data.mjs');
  const sc = sceneOf(process.env.PP_SCENE || JSON.parse(readFileSync(join(cwd, 'scene.json'), 'utf8')).id);
  const dir = join(cwd, 'shots');
  const shots = existsSync(dir) ? readdirSync(dir).filter((f) => /^step-\d+\.png$/.test(f)).sort((a, b) => parseInt(a.slice(5)) - parseInt(b.slice(5))) : [];
  if (!shots.length) return console.log(JSON.stringify({ critique: null, why: 'no screenshots' }));
  const model = { opus: 'claude-opus-5-5', sonnet: 'claude-sonnet-5-5', haiku: 'claude-haiku-5-5' }[process.env.PP_CRITIC] || process.env.PP_CRITIC;
  const r = await claudeJudge(model, { id: sc.id, looks: looksOf(sc), shots }, dir, CRITIC, CRITIC_SCHEMA());
  writeFileSync(join(cwd, `critique-${done + 1}.json`), JSON.stringify(r, null, 1));
  const v = r.verdict;
  const failed = existsSync(join(dir, 'failures.json')) ? JSON.parse(readFileSync(join(dir, 'failures.json'), 'utf8')).length : 0;
  console.log(JSON.stringify(v ? { critique: v, stop: v.overall >= 8 && failed === 0, ...(failed ? { notYet: `${failed} cut-off or off-stage text failures remain` } : {}) } : { critique: null, why: r.error || 'unreadable critique' }, null, 1));
}

// With PP_RENDER_HOST set, the render runs on that host through remote-run (on a copy of
// this checkout, the agent's out.json included) and its screenshots come back here.
// Only with PP_RENDER_VIA_REMOTE set: remote-run copies the whole checkout on every call,
// which costs minutes once results pile up, so the local browser is the default.
if (process.env.PP_RENDER_HOST && process.env.PP_RENDER_VIA_REMOTE) {
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync('remote-run', ['--host', process.env.PP_RENDER_HOST, '--back', 'shots', '--', 'bash', '-c', 'nix shell nixpkgs#chromium nixpkgs#nodejs -c env PP_RENDER_HOST= PP_RENDERS_DONE=1 node render.mjs'], { stdio: ['ignore', 'inherit', 'pipe'], encoding: 'utf8' });
  if (r.status !== 0) console.log(JSON.stringify({ error: 'render host failed', detail: String(r.stderr || '').split('\n').filter((l) => !/^copying|^remote-run:|nix\/store|Git tree|flake/.test(l)).slice(-5).join(' '), rendersLeft: MAX - done - 1 }));
  else await critique();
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
const { chromePath } = await import('./chrome.mjs');
const exe = chromePath();
const browser = await chromium.launch({ executablePath: exe });
const res = await measureRun(browser, { scene, words: words(scene.id), out, mode: 'contract' }, {});
await browser.close();
mkdirSync(join(cwd, 'shots'), { recursive: true });
res.shots.forEach((b, k) => writeFileSync(join(cwd, 'shots', `step-${k}.png`), b));
const c = contract(res, scene);
// Text cut off or off stage at any step (a camera move included) is a failure the agent
// must fix before it stops.
const failures = res.steps.flatMap((s, k) => s.snap.clipped.map((x) => ({ step: k, id: x.id, text: x.unit, why: x.why })));
writeFileSync(join(cwd, 'shots', 'failures.json'), JSON.stringify(failures));
const r = (x) => Math.round(x);
console.log(
  JSON.stringify(
    {
      pass: failures.length === 0,
      failures: failures.length ? { count: failures.length, first: failures.slice(0, 8), rule: 'no text may be cut off or off stage at any step; fix these before you stop' } : [],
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

// Rendered here (not on a render host): the critique follows the measurements.
if (!process.env.PP_RENDERS_DONE) await critique();
