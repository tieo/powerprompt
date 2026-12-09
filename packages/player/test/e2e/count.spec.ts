// Counters (anim=counting): pp.count runs an element's numbers up on the player's clock, every frame of it written
// by the player, a still at any t showing the counted value, and the count ending on the exact words.
import { expect, test, type Page } from '@playwright/test';
import { call, events, expectSound, model, plainResults, start } from './harness.js';

const doc = model('sources-count');
const COUNT = `
  pp.count('periods', { step: 1, duration: 2000, ease: 'linear' });
  pp.on('step', ({ step }) => { if (step === 2) pp.count('short', { duration: 2000, ease: 'linear' }); });
`;

const word = async (page: Page, id: string) => (await call<any>(page, 'inspect')).words.find((w: any) => w.id === id);

test('a still at any t shows the counted value, and the count ends on the exact words', async ({ page }) => {
  await start(page, { doc, results: plainResults(doc, { count: { js: COUNT } }), playing: false });
  const at = async (t: number) => {
    await call(page, 'still', 'count', 1, t);
    return word(page, 'periods');
  };
  let w = await at(0);
  expect(w.shown).toEqual(['0']);
  expect([w.counting, w.exact]).toEqual([true, true]);
  w = await at(1000);
  expect(w.shown).toEqual(['4,596,315,885']);
  w = await at(1500);
  expect(w.shown).toEqual(['6,894,473,828']);
  w = await at(2000);
  expect(w.shown).toEqual(['9,192,631,770']);
  expect([w.counting, w.exact]).toEqual([false, true]);
  expect(w.shown).toEqual(w.expected);
  // The same t gives the same frame however it is reached.
  await call(page, 'still', 'count', 1, 1500);
  await call(page, 'seek', 400);
  await call(page, 'tick', 1100);
  expect((await word(page, 'periods')).shown).toEqual(['6,894,473,828']);
  await expectSound(page);
  expect((await events(page, 'warning')).filter((e) => e.data.kind === 'words-overwritten')).toEqual([]);
});

test('a count in a timed state lands on the exact words when the state ends', async ({ page }) => {
  await start(page, { doc, results: plainResults(doc, { count: { js: COUNT } }), playing: false });
  // Step 2 is `#state(after: "1s")`: the 2 s count is squeezed into it.
  await call(page, 'still', 'count', 2, 500);
  expect((await word(page, 'short')).shown).toEqual(['983,58 €']);
  await call(page, 'still', 'count', 2, 1000);
  const w = await word(page, 'short');
  expect(w.shown).toEqual(['1.967,15 €']);
  expect(w.counting).toBe(false);
});

test('live, the count rises frame by frame and ends exact; moving on shows the words', async ({ page }) => {
  await start(page, { doc, results: plainResults(doc, { count: { js: COUNT } }) });
  await call(page, 'next');
  const seen: number[] = [];
  for (let i = 0; i < 6; i++) {
    const w = await word(page, 'periods');
    seen.push(Number(w.shown[0].replace(/,/g, '')));
    expect(w.exact).toBe(true);
    await page.waitForTimeout(250);
  }
  expect(seen.every((v, i) => i === 0 || v >= seen[i - 1])).toBe(true);
  expect(seen.some((v) => v > 0 && v < 9192631770)).toBe(true);
  await page.waitForTimeout(800);
  expect((await word(page, 'periods')).shown).toEqual(['9,192,631,770']);
  // Leaving the step early runs it to its end: the words are exact on every later step.
  await call(page, 'prev');
  await call(page, 'next');
  await call(page, 'next');
  expect((await word(page, 'periods')).shown).toEqual(['9,192,631,770']);
  await expectSound(page);
});

test('scene code writing the digits itself is still undone', async ({ page }) => {
  const js = COUNT + `setInterval(() => { const c = root.querySelector('[data-pp="periods"] .pp-ch'); if (c) c.textContent = '7'; }, 100);`;
  await start(page, { doc, results: plainResults(doc, { count: { js } }), playing: false });
  await call(page, 'still', 'count', 1, 1000);
  expect((await word(page, 'periods')).shown).toEqual(['4,596,315,885']);
  expect((await events(page, 'warning')).map((e) => `${e.data.kind}:${e.data.element}`)).toContain('words-overwritten:periods');
});
