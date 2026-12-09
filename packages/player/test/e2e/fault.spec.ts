// A scene whose code throws is reported and shown as unknown, never as a blank pretending to be fine; its words stay.
// Generated code runs isolated from the host page.
import { expect, test } from '@playwright/test';
import { call, events, expectSound, frameOf, model, plainResults, start } from './harness.js';

test('a scene throwing at mount is reported, marked unknown, and keeps its words', async ({ page }) => {
  const doc = model('sources-steps');
  await start(page, { doc, results: plainResults(doc, { a: { js: 'root.style.background = "#123"; null.boom();' } }) });
  const faults = await events(page, 'fault');
  expect(faults.map((f) => [f.data.scene, f.data.phase])).toEqual([['a', 'mount']]);
  const p = await call<any>(page, 'position');
  expect(p.status).toBe('unknown');
  await expect(frameOf(page).locator('.pp-fault')).toBeVisible();
  expect(await frameOf(page).locator('.pp-fault').getAttribute('title')).toMatch(/null/);
  await expectSound(page);
  // The next scene runs clean and says so.
  await call(page, 'go', 'b', 0);
  expect((await call<any>(page, 'position')).status).toBe('ok');
  await expect(frameOf(page).locator('.pp-fault')).toBeHidden();
});

test('throws on a step, in a timer and in a frame callback are reported with their phase', async ({ page }) => {
  const doc = model('sources-steps');
  const js = `
    pp.on('step', ({ step }) => { if (step === 1) throw new Error('step boom'); });
    setTimeout(() => { throw new Error('timer boom'); }, 300);
    pp.on('frame', ({ t }) => { if (pp.step === 2 && t > 100) throw new Error('frame boom'); });
  `;
  await start(page, { doc, results: plainResults(doc, { a: { js } }), playing: false });
  await call(page, 'tick', 400);
  await call(page, 'next');
  await call(page, 'next');
  await call(page, 'tick', 200);
  const phases = (await events(page, 'fault')).map((f) => `${f.data.phase}:${f.data.message}`);
  expect(phases).toContain('timer:timer boom');
  expect(phases).toContain('step:step boom');
  expect(phases).toContain('frame:frame boom');
  expect((await call<any>(page, 'position')).status).toBe('unknown');
  await expectSound(page);
});

test('scene code cannot reach the host page or its storage, and a missing result is reported', async ({ page }) => {
  const doc = model('sources-steps');
  const js = `
    let reached = [];
    try { reached.push(window.parent.document.title); } catch {}
    try { reached.push(localStorage.length); } catch {}
    try { reached.push(document.cookie); } catch {}
    if (reached.length) throw new Error('reached ' + JSON.stringify(reached));
    throw new Error('isolated');
  `;
  const results = plainResults(doc, { a: { js } });
  delete (results as Record<string, unknown>).b;
  await start(page, { doc, results });
  const faults = await events(page, 'fault');
  expect(faults.map((f) => f.data.message)).toEqual(['isolated']);
  await call(page, 'go', 'b', 0);
  const warnings = (await events(page, 'warning')).map((w) => `${w.data.kind}:${w.data.detail ?? ''}`);
  expect(warnings).toContain('missing-result:b');
  await expectSound(page);
});
