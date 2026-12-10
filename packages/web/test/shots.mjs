// Screenshots of the client beside the mock's frames, for the comparison with the decided design.
//   node test/shots.mjs <out dir> [name=query ...]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('@playwright/test');
const out = process.argv[2] ?? 'shots';
mkdirSync(out, { recursive: true });
const pairs = process.argv.slice(3).map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]);
const MOCK = fileURLToPath(new URL('../../../mocks/web/direction-f.html', import.meta.url));

const s = await serve();
const browser = await chromium.launch();
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, colorScheme: 'dark' });
  const p = await ctx.newPage();
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  p.on('pageerror', (e) => errors.push(String(e)));
  for (const [name, query] of pairs) {
    await p.goto(s.url + query);
    await p.waitForSelector('.app');
    await p.waitForTimeout(3500);
    await p.screenshot({ path: join(out, `${name}.png`) });
  }
  // The mock's frames at their own size: its canvas moved so the frame sits at the top left of a 1440 by 900 view.
  const m = await (await browser.newContext({ viewport: { width: 1440, height: 948 }, deviceScaleFactor: 1 })).newPage();
  await m.goto('file://' + MOCK);
  for (const [i, x, y] of [[0, 0, 0], [1, 1580, 0], [2, 3160, 0], [4, 1580, 1180]]) {
    await m.evaluate(([x, y]) => {
      const c = document.getElementById('canvas');
      c.style.transition = 'none';
      c.style.transform = `translate(${-x}px, ${-y}px)`;
    }, [x, y]);
    await m.waitForTimeout(2500);
    await m.screenshot({ path: join(out, `mock-${i + 1}.png`), clip: { x: 0, y: 48, width: 1440, height: 900 } });
  }
} finally {
  await browser.close();
  await s.stop();
}
console.log(errors.length ? errors.join('\n') : 'no console errors');
