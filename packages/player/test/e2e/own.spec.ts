// A scene whose body is only words shows them; scene code that copies a carried element does not break the
// hand-over of the next step.
import { expect, test } from '@playwright/test';
import type { Document } from '@powerprompt/syntax';
import { call, events, expectSound, model, start } from './harness.js';

const range = { line: 1, col: 1, endLine: 1, endCol: 22, start: 0, end: 21 };
const own: Document = {
  version: 1,
  look: null,
  lang: 'en',
  chapters: [],
  scenes: [{ id: 's1', label: null, look: null, lang: null, chapter: null, states: 0, words: { plain: 'Dropped words', inline: [{ t: 'text', v: 'Dropped words' }] }, elements: [], range }],
  carried: [],
  nextScene: 2,
  diagnostics: [],
};

test('a scene of only words shows them, without a result and with one that places them', async ({ page }) => {
  await start(page, { doc: own, results: {}, playing: false });
  let i = await expectSound(page);
  expect(i.words.map((w) => [w.id, w.shown])).toEqual([['s1/w', ['Dropped words']]]);
  // Without a result the element is missing and the words stand unstyled; a result that places it takes them.
  const missing = async () => (await events(page, 'warning')).filter((e) => e.data.kind === 'missing-element').length;
  const before = await missing();
  await call(page, 'update', own, { s1: { html: '<h1 data-pp="s1/w"></h1>', css: '#s1 h1{color:red}' } });
  i = await expectSound(page);
  expect(i.words.map((w) => w.shown)).toEqual([['Dropped words']]);
  expect(await missing()).toBe(before);
});

test('a copy of a carried element made by scene code does not hold the hand-over name twice', async ({ page }) => {
  const doc = model('sources-carry');
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const results = {
    one: { html: '<div data-pp="hero"></div><div data-pp="one/t1"></div>' },
    two: {
      html: '<div data-pp="hero"></div><div data-pp="tag"></div>',
      css: '#two [data-pp="tag"]{position:absolute;left:40px;top:100px} #two[data-step="1"] [data-pp="tag"]{left:400px}',
      // A torn-paper effect copies the element it tears, name and all.
      js: `pp.on('step', () => { const c = root.querySelector('[data-pp="tag"]').cloneNode(true); c.removeAttribute('data-pp'); root.append(c); });`,
    },
  };
  await start(page, { doc, results, transition: 'view', playing: false });
  await call(page, 'still', 1, 0, 100);
  await call(page, 'next');
  await call(page, 'seek', 1000);
  expect(errors.filter((e) => /duplicate view-transition-name/.test(e))).toEqual([]);
  expect((await events(page, 'warning')).filter((e) => e.data.kind === 'view-transition-skipped')).toEqual([]);
});
