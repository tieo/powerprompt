// Where the remaining pixel difference between a still and the live frame comes from. On prod-pi (Opus), the frame
// reached by playing and the frame reached in one jump have identical DOM, computed styles, boxes, SVG attributes
// and animation times; each is stable over time and a still is reproducible to the pixel; yet Chromium shows a few
// antialiased edge pixels differently for the two. Neither GPU rasterisation nor the GPU itself is the cause: the
// difference stays with both switched off. What differs is Chromium's rendering of one and the same page state,
// below anything the player sets.
import { chromium, expect, test, type Page } from '@playwright/test';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { call, libs, pageState, smoke, start } from './harness.js';

const shot = async (page: Page) => PNG.sync.read(await page.locator('iframe').screenshot({ animations: 'allow' }));
const diff = (a: PNG, b: PNG) => pixelmatch(a.data, b.data, null, a.width, a.height, { threshold: 0 });

async function liveAndStill(page: Page) {
  const f = smoke('c-tools-all--claude-opus-5-5--prod-pi');
  const opts = { doc: f.doc, results: { [f.doc.scenes[0].id]: f.result }, libs };
  await start(page, opts);
  await call(page, 'next');
  await call(page, 'next');
  await page.waitForTimeout(900);
  const live = await call<any>(page, 'pause');
  const a = await shot(page);
  const sa = await pageState(page);
  await page.waitForTimeout(500);
  const stable = diff(a, await shot(page));
  await start(page, { ...opts, playing: false });
  await call(page, 'still', 0, 2, live.t);
  const b = await shot(page);
  const sb = await pageState(page);
  await start(page, { ...opts, playing: false });
  await call(page, 'still', 0, 2, live.t);
  const c = await shot(page);
  return { pixels: diff(a, b), sameState: sa === sb, liveStable: stable, stillReproducible: diff(b, c) };
}

const RESULTS: Record<string, unknown> = {};
test.afterAll(() => console.log('raster cause:', JSON.stringify(RESULTS)));

for (const [name, args] of Object.entries({ default: [], 'no GPU': ['--disable-gpu'], 'no GPU raster': ['--disable-gpu-rasterization'] }))
  test(`same page state, stable frames, a few pixels apart: ${name}`, async () => {
    const browser = await chromium.launch({ executablePath: process.env.PP_CHROMIUM, args });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const r = await liveAndStill(page);
    RESULTS[name] = r;
    await browser.close();
    expect(r.sameState).toBe(true);
    expect(r.liveStable).toBe(0);
    expect(r.stillReproducible).toBe(0);
    expect(r.pixels).toBeLessThan(100);
  });
