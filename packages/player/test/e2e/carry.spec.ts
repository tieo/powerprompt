// R44: an element labelled the same in consecutive scenes or states is handed over: it moves from its old box to
// its new one (FLIP), or morphs as one view-transition group.
import { expect, test, type Page } from '@playwright/test';
import { call, expectSound, frameOf, model, start } from './harness.js';

const doc = model('sources-carry');
const results = {
  one: {
    html: '<div data-pp="hero"></div><div data-pp="one/t1"></div>',
    css: '#one [data-pp="hero"]{position:absolute;left:40px;top:40px;font:700 30px/1 "DejaVu Sans"} #one [data-pp="one/t1"]{position:absolute;left:40px;top:300px;font:24px "DejaVu Sans"}',
  },
  two: {
    html: '<div data-pp="hero"></div><div data-pp="tag"></div>',
    css: '#two [data-pp="hero"]{position:absolute;left:700px;top:400px;font:700 90px/1 "DejaVu Sans"} #two [data-pp="tag"]{position:absolute;left:40px;top:100px;font:40px "DejaVu Sans"} #two[data-step="1"] [data-pp="tag"]{left:400px}',
  },
};

const box = (page: Page, id: string) =>
  frameOf(page).evaluate((id) => {
    const r = document.querySelector(`[data-pp="${id}"]`)!.getBoundingClientRect();
    const v = document.querySelector('.pp-viewport')!.getBoundingClientRect();
    return { x: r.x - v.x, y: r.y - v.y, w: r.width, h: r.height };
  }, id);

test('a carried element moves between its boxes across scenes (FLIP)', async ({ page }) => {
  await start(page, { doc, results, transition: 'flip', flipMs: 400, playing: false });
  const from = await box(page, 'hero');
  await call(page, 'still', 1, 0, 0);
  const at0 = await box(page, 'hero');
  await call(page, 'still', 1, 0, 100);
  const mid = await box(page, 'hero');
  await call(page, 'still', 1, 0, 1000);
  const to = await box(page, 'hero');
  expect(Math.abs(at0.x - from.x)).toBeLessThan(1);
  expect(Math.abs(at0.y - from.y)).toBeLessThan(1);
  // Part of the way, on the hand-over's easing, at a quarter of its duration.
  expect(mid.x).toBeGreaterThan(from.x + 20);
  expect(mid.x).toBeLessThan(to.x - 20);
  expect(mid.w).toBeGreaterThan(from.w);
  expect(mid.w).toBeLessThan(to.w);
  await expectSound(page);
});

test('a carried element morphs as one view-transition group across scenes and states', async ({ page }) => {
  await start(page, { doc, results, transition: 'view', playing: false });
  await call(page, 'still', 1, 0, 100);
  const groups = await frameOf(page).evaluate(() =>
    document.getAnimations().map((a) => (a.effect as KeyframeEffect).pseudoElement).filter(Boolean),
  );
  expect(groups.some((g) => /::view-transition-group\(pp-hero-/.test(g!))).toBe(true);
  // Within a scene the label `tag` carries Alpha into Beta: the same element, new words, one group.
  await call(page, 'still', 1, 1, 100);
  const inScene = await frameOf(page).evaluate(() =>
    document.getAnimations().map((a) => (a.effect as KeyframeEffect).pseudoElement).filter(Boolean),
  );
  expect(inScene.some((g) => /::view-transition-group\(pp-tag-/.test(g!))).toBe(true);
  const i = await expectSound(page);
  expect(i.words.find((w) => w.id === 'tag')!.shown).toEqual(['Beta']);
  await call(page, 'seek', 2000);
  const done = await frameOf(page).evaluate(() => document.getAnimations().filter((a) => (a.effect as KeyframeEffect).pseudoElement).length);
  expect(done).toBe(0);
});

test('smoke fixtures carried across two scenes by their shared label', async ({ page }) => {
  const { smoke } = await import('./harness.js');
  const a = smoke('c-tools-all--claude-opus-5-5--pol-schengen-vertrag');
  const b = smoke('c-tools-all--claude-opus-5-5--pol-schengen-heute');
  const both = { ...a.doc, scenes: [a.doc.scenes[0], b.doc.scenes[0]], carried: [{ id: 'staaten', scenes: [a.doc.scenes[0].id, b.doc.scenes[0].id] }] };
  await start(page, { doc: both, results: { [a.doc.scenes[0].id]: a.result, [b.doc.scenes[0].id]: b.result }, transition: 'view', playing: false });
  await call(page, 'still', 1, 0, 50);
  const groups = await frameOf(page).evaluate(() =>
    document.getAnimations().map((a) => (a.effect as KeyframeEffect).pseudoElement).filter(Boolean),
  );
  expect(groups.some((g) => /::view-transition-group\(pp-staaten-/.test(g!))).toBe(true);
  await expectSound(page);
});

test('a move to another scene morphs over moveMs; live, its animations run on the compositor, paused they keep the clock', async ({ page }) => {
  await start(page, { doc, results, transition: 'view', moveMs: 700 });
  await call(page, 'next');
  const vt = () =>
    frameOf(page).evaluate(() =>
      document
        .getAnimations()
        .filter((a) => (a.effect as KeyframeEffect).pseudoElement?.startsWith('::view-transition-group'))
        .map((a) => ({ name: (a.effect as KeyframeEffect).pseudoElement, state: a.playState, ms: a.effect!.getTiming().duration })),
    );
  await expect.poll(async () => (await vt()).length).toBeGreaterThan(0);
  const live = await vt();
  expect(live.some((a) => /pp-hero-/.test(a.name!))).toBe(true);
  for (const a of live) expect(a).toMatchObject({ state: 'running', ms: 700 });
  await call(page, 'pause');
  const paused = await vt();
  // Paused within the 700 ms the move takes: still on screen, now on the player's clock.
  expect(paused.length).toBeGreaterThan(0);
  for (const a of paused) expect(a.state).toBe('paused');
});

test('a step forward within a scene keeps the default view-transition duration', async ({ page }) => {
  await start(page, { doc, results, transition: 'view', playing: false, moveMs: 700 });
  await call(page, 'still', 1, 1, 50);
  const ms = await frameOf(page).evaluate(() =>
    document
      .getAnimations()
      .filter((a) => (a.effect as KeyframeEffect).pseudoElement?.startsWith('::view-transition-group'))
      .map((a) => a.effect!.getTiming().duration),
  );
  expect(ms.length).toBeGreaterThan(0);
  for (const d of ms) expect(d).not.toBe(700);
});
