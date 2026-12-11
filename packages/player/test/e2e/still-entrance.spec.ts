// A still taken after a CSS entrance has ended shows the element entered: the entrance counts from the step's
// start, not from the moment the still's clock first looked at the page.
import { expect, test } from '@playwright/test';
import { call, frameOf, model, start } from './harness.js';

test('a still 4 s into a step shows an element whose CSS entrance ended at 0.6 s', async ({ page }) => {
  const doc = model('scenes-eng-kabel');
  const sc = doc.scenes[0];
  const result = { html: '<div class="box"></div>', css: `#${sc.id} .box{position:absolute;left:100px;top:100px;width:200px;height:200px;background:#fd0;opacity:0;animation:in .6s forwards}@keyframes in{to{opacity:1}}` };
  await start(page, { doc, results: { [sc.id]: result }, playing: false });
  await call(page, 'still', 0, 0, 4000);
  const op = await frameOf(page).locator('.box').evaluate((e) => getComputedStyle(e).opacity);
  expect(op).toBe('1');
});
