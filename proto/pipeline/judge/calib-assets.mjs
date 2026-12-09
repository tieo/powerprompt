// Calibration subjects for the beauty judge, written to work/calib/<id>/step-<k>.png
// with a subject.json each:
//   references: slides of real talks (judge/refs.json), fetched from Speaker Deck;
//   old: the first chat's output (the old implementation's bold-signal showcase),
//        rendered state by state in its own runtime.
//   node judge/calib-assets.mjs <showcase.html> <runtime.html>
// The old files come from the previous code's history, which is not in this repo.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [showcase, runtime] = process.argv.slice(2);
if (!showcase || !runtime) {
  console.error('usage: node judge/calib-assets.mjs <showcase.html> <runtime.html>');
  process.exit(2);
}
const out = join(root, 'work/calib');
const src = JSON.parse(readFileSync(join(root, 'data/source.json'), 'utf8'));
const exe = process.env.CHROME || execFileSync('sh', ['-c', 'command -v chromium'], { encoding: 'utf8' }).trim();
const browser = await chromium.launch({ executablePath: exe });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });

for (const ref of JSON.parse(readFileSync(join(root, 'judge/refs.json'), 'utf8'))) {
  const dir = join(out, ref.id);
  mkdirSync(dir, { recursive: true });
  const shots = [];
  for (const [k, n] of ref.slides.entries()) {
    const r = await ctx.request.get(`https://files.speakerdeck.com/presentations/${ref.deck}/slide_${n}.jpg`);
    if (!r.ok()) throw new Error(`${ref.id} slide ${n}: http ${r.status()}`);
    const f = `step-${k}.jpg`;
    writeFileSync(join(dir, f), await r.body());
    shots.push(f);
  }
  writeFileSync(join(dir, 'subject.json'), JSON.stringify({ id: ref.id, kind: 'reference', source: ref.source, url: ref.url, looks: [ref.look], shots }, null, 1));
  console.log(ref.id, shots.length, 'states');
}

// The old showcase's slides 3 to 5 carry the same words and looks as scenes s1 to s3.
const html = readFileSync(runtime, 'utf8').replace('{{SLIDES}}', readFileSync(showcase, 'utf8'));
const page = await ctx.newPage();
await page.setContent(html, { waitUntil: 'load' });
const scenes = { 3: 's1', 4: 's2', 5: 's3' };
for (const [slide, sid] of Object.entries(scenes)) {
  const sc = src.structure.scenes.find((s) => s.id === sid);
  const dir = join(out, `old-${sid}`);
  mkdirSync(dir, { recursive: true });
  await page.evaluate((n) => (location.hash = '#' + n), Number(slide));
  await page.waitForTimeout(900);
  const clicks = await page.evaluate((n) => Number(document.querySelectorAll('.slide')[n - 1].dataset.clicks || 0), Number(slide));
  const shots = [];
  for (let k = 0; k <= clicks; k++) {
    if (k) {
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(900);
    }
    const f = `step-${k}.png`;
    await page.screenshot({ path: join(dir, f) });
    shots.push(f);
  }
  const looks = [sc.look, ...sc.states.map((s) => s.look), ...sc.elements.map((e) => e.look)].filter(Boolean);
  writeFileSync(join(dir, 'subject.json'), JSON.stringify({ id: `old-${sid}`, kind: 'old', scene: sid, looks, shots }, null, 1));
  console.log(`old-${sid}`, shots.length, 'states');
}
await browser.close();
