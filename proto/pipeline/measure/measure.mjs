// Measures every generated render (runs/<variant>/<model>/<scene>.json) and the
// crooked fixtures in headless Chromium, writing results/<same path>.json.
// usage: node measure/measure.mjs [filter-substring]
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
import { measureRun } from './run-scene.mjs';
import { checks, contract } from './checks.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
import { scene as sceneOf, words, edited, runsDir, resultsDir, DATA } from '../data.mjs';
const filter = process.argv[2] || '';

function chromePath() {
  if (process.env.CHROME) return process.env.CHROME;
  return execFileSync('sh', ['-c', 'command -v chromium || command -v chromium-browser'], { encoding: 'utf8' }).trim();
}

const jobs = [];
for (const variant of existsSync(runsDir) ? readdirSync(runsDir) : [])
  for (const model of readdirSync(join(runsDir, variant)))
    for (const f of readdirSync(join(runsDir, variant, model)).filter((f) => f.endsWith('.json'))) {
      const run = JSON.parse(readFileSync(join(runsDir, variant, model, f), 'utf8'));
      jobs.push({ key: `${variant}/${model}/${f}`, run });
    }
// The crooked fixtures are renders of the source set's scene s4.
if (DATA === 'source') execFileSync('node', [join(here, 'fixtures/make.mjs')]);
if (DATA === 'source') for (const f of readdirSync(join(here, 'fixtures')).filter((f) => f.endsWith('.json')))
  jobs.push({ key: `fixture/known/${f}`, run: { variant: 'fixture', model: f.replace('.json', ''), scene: 's4', out: JSON.parse(readFileSync(join(here, 'fixtures', f), 'utf8')) } });

const launch = () => chromium.launch({ executablePath: chromePath(), args: ['--font-render-hinting=none'] });
// A browser that died mid-run is started again, so one bad page never fails every run after it.
let browser = await launch();
for (const { key, run } of jobs.filter((j) => j.key.includes(filter))) {
  const dest = join(resultsDir, key);
  mkdirSync(dirname(dest), { recursive: true });
  const scene = sceneOf(run.scene);
  if (!run.out) {
    writeFileSync(dest, JSON.stringify({ key, run: strip(run), failed: run.parseError || 'no output' }));
    console.log(key, 'no output');
    continue;
  }
  const t0 = Date.now();
  if (!browser.isConnected()) browser = await launch();
  try {
    const res = await measureRun(
      browser,
      { scene, words: words(scene.id), editedWords: edited.words[scene.id], out: run.out, mode: run.variant === 'c-free' ? 'free' : 'contract' },
      { capture: run.variant !== 'fixture' },
    );
    const looks = checks(scene.id, res.steps, res.shots);
    const con = contract(res, scene);
    writeFileSync(dest, JSON.stringify({ key, run: strip(run), res, looks, contract: con }));
    console.log(key, `${looks.filter((c) => c.pass).length}/${looks.length} looks`, `steps ${con.steps}`, `clipped ${con.clipped}`, `words ${con.wordsExact}`, `${Date.now() - t0} ms`);
  } catch (e) {
    writeFileSync(dest, JSON.stringify({ key, run: strip(run), failed: String(e.stack || e) }));
    console.log(key, 'measure failed', String(e.message || e).slice(0, 200));
  }
}
await browser.close();

function strip(run) {
  const { raw, ...rest } = run;
  return rest;
}
