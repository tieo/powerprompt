// One-off probe: do steps and scene changes on the stage animate, and does a shared label carry across scenes?
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('@playwright/test');
const s = await serve();
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const diff = (a, c) => { let n = 0; for (let i = 0; i < a.length && i < c.length; i++) if (a[i] !== c[i]) n++; return n + Math.abs(a.length - c.length); };
async function film(label, act) {
  const st = p.getByTestId('stage');
  await act();
  const shots = []; const t0 = Date.now();
  for (const ms of [30, 120, 250, 450, 800, 1500, 2500]) { while (Date.now() - t0 < ms) await p.waitForTimeout(5); shots.push(await st.screenshot()); }
  const last = shots.at(-1);
  console.log(label, '| differs from the settled frame at 30..1500 ms:', shots.slice(0, -1).map((x) => diff(x, last)).join(' '));
}
await p.goto(s.url + '?fixture=&line=1');
await p.waitForSelector('[data-testid=stage][data-ready]', { timeout: 20000 });
const lineOf = (needle) => p.evaluate((n) => { const src = window.pp.get().source; return src.slice(0, src.indexOf(n)).length; }, needle);
const to = async (needle) => { const at = await lineOf(needle); await p.evaluate((a) => { window.pp.editor.moveCursor(a); }, at); };
await to('<y2038>'); await p.waitForTimeout(3000);
const vt = await p.evaluate(() => 'startViewTransition' in document);
console.log('view transitions in this browser:', vt);
await film('y2038 -> leap (shares <counter>), by cursor', () => to('<leap>'));
await p.waitForTimeout(1000);
const st = p.getByTestId('stage'); const bx = await st.boundingBox();
await film('leap, click on stage (next step)', () => p.mouse.click(bx.x + bx.width / 2, bx.y + bx.height / 2));
await b.close(); await s.stop();
