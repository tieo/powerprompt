// The checks a generation runs on its own result: where each word element is, how much of it the stage's edge or a
// clipping box hides, and a picture of the stage for the critic, taken while the player's clock stands still.
import { expect, test } from '@playwright/test';
import type { Measurement } from '../../src/types.js';
import { call, model, start } from './harness.js';

test('letters past the stage edge or under a clipping box count as cut; hidden elements are not checked', async ({ page }) => {
  const doc = model('sources-steps');
  const ids = [...new Set(doc.scenes[0].elements.filter((e) => e.words && e.kind !== 'notes').map((e) => e.id))];
  const [a, b, c] = ids;
  const html = `<div data-pp="${a}"></div><div class="clip"><div data-pp="${b}"></div></div><div data-pp="${c}"></div>`;
  const css = `[data-pp]{position:absolute;font:40px/1 "DejaVu Sans";white-space:nowrap}
    [data-pp="${a}"]{left:1150px;top:40px}
    .clip{position:absolute;left:40px;top:200px;width:60px;height:60px;overflow:hidden}
    [data-pp="${b}"]{left:0;top:0}
    [data-pp="${c}"]{left:40px;top:400px;opacity:0}`;
  await start(page, { doc, results: { [doc.scenes[0].id]: { html, css } }, playing: false });
  const m = await call<Measurement>(page, 'measure');
  const by = Object.fromEntries(m.words.map((w) => [w.id, w]));
  expect(by[a].cut).toBeGreaterThan(0);
  expect(by[a].cut).toBeLessThan(by[a].letters);
  expect(by[b].cut).toBeGreaterThan(0);
  expect(by[c].shown).toBe(false);
  expect(by[c].cut).toBe(0);
  expect(by[a].box.x).toBeCloseTo(1150, 0);
});

test('a picture of the stage comes back while the clock is paused', async ({ page }) => {
  const doc = model('sources-steps');
  const id = doc.scenes[0].id;
  await start(page, { doc, results: { [id]: { html: '<div data-pp="a/st1"></div>', css: `#${id}{background:#f4f1ea}` } }, playing: false });
  const url = await call<string>(page, 'capture');
  expect(url.startsWith('data:image/jpeg;base64,')).toBe(true);
  const size = await page.evaluate(async (u) => {
    const img = new Image();
    img.src = u;
    await img.decode();
    return [img.width, img.height];
  }, url);
  expect(size).toEqual([640, 360]);
});
