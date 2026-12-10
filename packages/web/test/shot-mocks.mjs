// Screenshots of the edit-UI directions as they open, for comparing them side by side.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('@playwright/test');
const dir = fileURLToPath(new URL('../../../mocks/web/edit/', import.meta.url));
const out = process.argv[2] ?? 'shots-mocks';
const b = await chromium.launch();
for (const d of ['a', 'b', 'c', 'd']) {
  const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(`file://${dir}direction-${d}.html`);
  await p.waitForTimeout(4000);
  await p.keyboard.press('1');
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}/${d}.png` });
  console.log(d, 'errors', errs.length, errs[0] ?? '');
  await p.close();
}
await b.close();
