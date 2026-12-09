// Validates derived checks: each one's good and bad render are measured in headless
// Chromium, and the check survives only when it passes the good render and fails the
// bad one (and, where the repo has hand-made fixtures for that look, gets those right
// too). Survivors are then run on every measured result. Writes
// work/derive/<model>/summary.json.
//   node derive/validate.mjs <model>
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { chromium } from 'playwright-core';
import { measureRun } from '../measure/run-scene.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [model, flag] = process.argv.slice(2);
// --apply-only reuses the validation in summary.json and only reruns the survivors on the results.
const applyOnly = flag === '--apply-only';
import { scene as sceneOf, words, deriveDir, resultsDir } from '../data.mjs';
const dir = join(deriveDir, model);

// Hand-made renders with a known answer for a look: name -> expected pass.
const FIXTURES = {
  's4-e1': { 'rotated-line': false, 'same-tilt': false, 'mild-wobble': false, jagged: true },
};

// Runs a check body on measured steps in a fresh context with a time limit; a check
// that throws or returns no boolean counts as an error, never as a pass.
export function runCheck(body, steps, scene) {
  try {
    const r = vm.runInNewContext(`(function (steps, scene) { ${body}\n })(steps, scene)`, { steps: JSON.parse(JSON.stringify(steps)), scene, Math, JSON, Number, String, Array, Object }, { timeout: 1000 });
    if (!r || typeof r.pass !== 'boolean') return { pass: null, value: 'no {pass} returned' };
    return { pass: r.pass, value: String(r.value ?? '') };
  } catch (e) {
    return { pass: null, value: 'error: ' + String(e.message || e).slice(0, 120) };
  }
}

const exe = applyOnly ? null : process.env.CHROME || execFileSync('sh', ['-c', 'command -v chromium'], { encoding: 'utf8' }).trim();
const browser = applyOnly ? null : await chromium.launch({ executablePath: exe });
const strip = (res) => res.steps.map(({ jpeg, full, capture, ...s }) => s);
const measure = async (scene, out) => strip(await measureRun(browser, { scene, words: words(scene.id), out, mode: 'contract' }, {}));

execFileSync('node', [join(root, 'measure/fixtures/make.mjs')]);
const summary = applyOnly ? { ...JSON.parse(readFileSync(join(dir, 'summary.json'), 'utf8')), onRuns: {} } : { model, looks: [] };
for (const f of applyOnly ? [] : readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'summary.json')) {
  const d = JSON.parse(readFileSync(join(dir, f), 'utf8'));
  const scene = sceneOf(d.scene);
  const rec = { id: d.id, scene: d.scene, look: d.look, target: d.target, survived: false };
  if (!d.derived || typeof d.derived.check !== 'string' || !d.derived.good || !d.derived.bad) {
    rec.reason = 'no check or renders: ' + (d.error || 'incomplete reply');
    summary.looks.push(rec);
    continue;
  }
  try {
    rec.good = runCheck(d.derived.check, await measure(scene, d.derived.good), scene);
    rec.bad = runCheck(d.derived.check, await measure(scene, d.derived.bad), scene);
  } catch (e) {
    rec.reason = 'render failed: ' + String(e.message || e).slice(0, 160);
    summary.looks.push(rec);
    continue;
  }
  rec.fixtures = {};
  for (const [name, want] of Object.entries(FIXTURES[d.id] || {})) {
    const out = JSON.parse(readFileSync(join(root, 'measure/fixtures', name + '.json'), 'utf8'));
    const got = runCheck(d.derived.check, await measure(scene, out), scene);
    rec.fixtures[name] = { want, got: got.pass, value: got.value };
  }
  const fixturesOk = Object.values(rec.fixtures).every((x) => x.got === x.want);
  rec.survived = rec.good.pass === true && rec.bad.pass === false && fixturesOk;
  rec.reason = rec.survived ? 'passes good, fails bad' + (Object.keys(rec.fixtures).length ? ', fixtures right' : '') : rec.good.pass !== true ? 'fails its own good render' : rec.bad.pass !== false ? 'passes its own bad render' : 'gets a hand-made fixture wrong';
  rec.check = d.derived.check;
  summary.looks.push(rec);
  console.log(d.id.padEnd(12), rec.survived ? 'SURVIVED' : 'dropped ', rec.reason, '| good:', rec.good.value, '| bad:', rec.bad.value);
}
if (browser) await browser.close();

// Survivors on every measured run.
summary.onRuns = {};
const rd = resultsDir;
for (const v of existsSync(rd) ? readdirSync(rd).filter((x) => !x.endsWith('.json') && x !== 'fixture') : [])
  for (const m of readdirSync(join(rd, v)))
    for (const f of readdirSync(join(rd, v, m))) {
      const r = JSON.parse(readFileSync(join(rd, v, m, f), 'utf8'));
      if (!r.res) continue;
      const scene = sceneOf(r.run.scene);
      const steps = r.res.steps.map(({ jpeg, full, capture, ...s }) => s);
      summary.onRuns[`${v}/${m}/${f.replace('.json', '')}`] = summary.looks.filter((l) => l.survived && l.scene === scene.id).map((l) => ({ id: l.id, ...runCheck(l.check, steps, scene) }));
    }
summary.survived = summary.looks.filter((l) => l.survived).length;
summary.total = summary.looks.length;
writeFileSync(join(dir, 'summary.json'), JSON.stringify(summary, null, 1));
console.log(`${summary.survived}/${summary.total} derived checks survived`);
