// Drives pick.html in headless Chromium at 400 and 1280 px: frames report their step,
// stepping both ways, a pick stored and exported, the large view and Esc, reveal, and
// no control cut off. Prints the findings as JSON.
//   node measure/pick-check.mjs
import { chromium } from 'playwright-core';
import { execSync } from 'node:child_process';
const b = await chromium.launch({ executablePath: execSync('command -v chromium').toString().trim() });
const res = {};
for (const w of [400, 1280]) {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + process.cwd() + '/pick.html');
  // Scroll through so lazy frames load.
  for (let y = 0; y < 20000; y += 600) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(150); }
  await p.evaluate(() => scrollTo(0, 0));
  await p.waitForTimeout(800);
  const r = await p.evaluate(() => ({
    sw: document.documentElement.scrollWidth, tiles: document.querySelectorAll('.tile').length,
    reported: [...document.querySelectorAll('.tile .dots')].filter((d) => d.children.length).length,
    unknown: document.querySelectorAll('.tile .dots .unk').length,
  }));
  const t = p.locator('.tile:has(.dots i)').first();
  const before = await t.locator('.dots').innerHTML();
  await t.locator('[data-act=next]').click(); await p.waitForTimeout(900);
  r.stepped = (await t.locator('.dots').innerHTML()) !== before;
  await t.locator('[data-act=prev]').click(); await p.waitForTimeout(900);
  r.back = (await t.locator('.dots').innerHTML()) === before;
  const f = p.locator('.tile:has(.dots .unk)').first();
  await f.scrollIntoViewIfNeeded();
  const a = await f.locator('.screen').screenshot();
  await f.locator('[data-act=next]').click(); await p.waitForTimeout(1500);
  const c = await f.locator('.screen').screenshot();
  r.freeStepped = !a.equals(c);
  await t.locator('[data-act=pick]').click();
  r.picked = await t.evaluate((e) => e.classList.contains('picked'));
  r.stored = await p.evaluate(() => localStorage.getItem('pp-picks-v1'));
  r.exportHas = (await p.locator('#out').inputValue()).includes('"s1"');
  await p.reload(); await p.waitForTimeout(500);
  r.keptAfterReload = await p.locator('.tile.picked').count();
  await p.locator('.tile').first().locator('[data-act=max]').click(); await p.waitForTimeout(900);
  r.bigOpen = await p.evaluate(() => document.getElementById('dlg').open);
  r.bigDots = await p.locator('#bigDots').innerHTML();
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  r.bigClosed = !(await p.evaluate(() => document.getElementById('dlg').open));
  await p.locator('#reveal').click();
  r.revealShows = await p.locator('.tile .who:not([hidden])').count();
  r.cutControls = await p.evaluate(() => [...document.querySelectorAll('button, .who, .lbl')].filter((e) => e.offsetParent && (e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth)).map((e) => e.textContent.trim() || e.title).slice(0, 5));
  r.errors = errs;
  if (w === 400) await p.screenshot({ path: 'work/pick-400.png' });
  res[w] = r;
  await ctx.close();
}
console.log(JSON.stringify(res, null, 1));
await b.close();
