// Calibration subjects for the beauty judge, from the sets in judge/refs.json, written
// to work/calib/<id>/step-<k>.(png|jpg) with a subject.json each. Capture kinds:
//   speakerdeck  slide images of a deck
//   page         a web page at 1280x720, scrolled to a position or with a text centred
//   video        frames of a recorded piece at fractions of its length (needs ffmpeg)
//   old          a slide of the first chat's showcase, stepped in its own runtime
//   node judge/calib-assets.mjs <showcase.html> <runtime.html>
// The first chat's files come from the previous code's history, which is not in this repo.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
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
const sets = JSON.parse(readFileSync(join(root, 'judge/refs.json'), 'utf8'));
const out = join(root, 'work/calib');
// The sets decide the subjects: nothing from an earlier set stays behind.
rmSync(out, { recursive: true, force: true });
const exe = process.env.CHROME || execFileSync('sh', ['-c', 'command -v chromium'], { encoding: 'utf8' }).trim();
const browser = await chromium.launch({ executablePath: exe });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const oldHtml = readFileSync(runtime, 'utf8').replace('{{SLIDES}}', readFileSync(showcase, 'utf8'));

async function capture(item, dir) {
  const c = item.capture;
  const shots = [];
  if (c.kind === 'speakerdeck') {
    for (const [k, n] of c.slides.entries()) {
      const r = await ctx.request.get(`https://files.speakerdeck.com/presentations/${c.deck}/slide_${n}.jpg`);
      if (!r.ok()) throw new Error(`${item.id} slide ${n}: http ${r.status()}`);
      writeFileSync(join(dir, `step-${k}.jpg`), await r.body());
      shots.push(`step-${k}.jpg`);
    }
  } else if (c.kind === 'page') {
    const p = await ctx.newPage();
    await p.goto(item.url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(2500);
    for (const [k, s] of c.states.entries()) {
      if (s.centre) {
        const found = await p.evaluate((t) => {
          const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          for (let n = w.nextNode(); n; n = w.nextNode()) if (n.textContent.includes(t)) return n.parentElement.scrollIntoView({ block: 'center' }), true;
          return false;
        }, s.centre);
        if (!found) throw new Error(`${item.id}: text "${s.centre}" not on the page`);
      } else await p.evaluate((y) => scrollTo(0, y), s.scrollY || 0);
      await p.waitForTimeout(1500);
      await p.screenshot({ path: join(dir, `step-${k}.png`) });
      shots.push(`step-${k}.png`);
    }
    await p.close();
  } else if (c.kind === 'video') {
    const r = await ctx.request.get(c.video);
    if (!r.ok()) throw new Error(`${item.id}: video http ${r.status()}`);
    const f = join(dir, 'video.mp4');
    writeFileSync(f, await r.body());
    const d = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }));
    for (const [k, at] of c.at.entries()) {
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(d * at), '-i', f, '-frames:v', '1', join(dir, `step-${k}.png`)]);
      shots.push(`step-${k}.png`);
    }
    rmSync(f);
  } else if (c.kind === 'old') {
    const p = await ctx.newPage();
    await p.setContent(oldHtml, { waitUntil: 'load' });
    await p.evaluate((n) => (location.hash = '#' + n), c.slide);
    await p.waitForTimeout(900);
    const clicks = await p.evaluate((n) => Number(document.querySelectorAll('.slide')[n - 1].dataset.clicks || 0), c.slide);
    for (let k = 0; k <= clicks; k++) {
      if (k) {
        await p.keyboard.press('ArrowRight');
        await p.waitForTimeout(900);
      }
      await p.screenshot({ path: join(dir, `step-${k}.png`) });
      shots.push(`step-${k}.png`);
    }
    await p.close();
  } else throw new Error(`${item.id}: unknown capture kind ${c.kind}`);
  return shots;
}

for (const [set, kind] of [['good', 'reference'], ['bad', 'old']])
  for (const item of sets[set]) {
    const dir = join(out, item.id);
    mkdirSync(dir, { recursive: true });
    const shots = await capture(item, dir);
    writeFileSync(join(dir, 'subject.json'), JSON.stringify({ id: item.id, kind, entry: item.entry || null, source: item.source, url: item.url || null, looks: [item.look], shots }, null, 1));
    console.log(item.id, shots.length, 'state(s)');
  }
await browser.close();
