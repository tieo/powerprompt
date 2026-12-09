// R6, P4: the player alone writes the words. Generated code that overwrites, removes or adds to them is undone
// before paint and reported; every generated scene of the bench smoke tier shows its exact words at every step.
import { expect, test } from '@playwright/test';
import { call, events, expectSound, libs, model, plainResults, SMOKE, smoke, start } from './harness.js';

const HOSTILE = `
  const a = root.querySelector('[data-pp="a/st1"]');
  a.textContent = 'HACKED';                                   // replace the text
  const b = root.querySelector('[data-pp="a/st2"]');
  b.querySelector('.pp-ch').textContent = 'X';                // change one letter
  b.append(document.createTextNode(' extra'));                // add words
  root.querySelector('[data-pp="a/st3"]').remove();           // remove the element
  setTimeout(() => { a.querySelector('.pp-ch').firstChild.data = 'Z'; }, 500);   // later, on the clock
  setInterval(() => { b.innerHTML = '<b>Totally different</b>'; }, 700);
`;

test('words stay exact after generated code tries to overwrite them', async ({ page }) => {
  const doc = model('sources-steps');
  await start(page, { doc, results: plainResults(doc, { a: { js: HOSTILE } }), playing: false });
  await expectSound(page, 'after mount');
  await call(page, 'tick', 2000);
  await expectSound(page, 'after the timers ran');
  for (let k = 0; k < 2; k++) {
    await call(page, 'next');
    await expectSound(page, `after next ${k}`);
  }
  const warnings = (await events(page, 'warning')).map((e) => `${e.data.kind}:${e.data.element ?? ''}`);
  expect(warnings).toContain('words-overwritten:a/st1');
  expect(warnings).toContain('words-overwritten:a/st2');
  expect(warnings).toContain('missing-element:a/st3');
  // The words as the source holds them, smart quotes set for German.
  const i = await call<any>(page, 'inspect');
  expect(i.words.find((w: any) => w.id === 'a/st1').shown).toEqual(['Erster Schritt', '„Anführung“ und fett']);
});

test('a words-only edit refills the mounted scene within 300 ms without remounting', async ({ page }) => {
  const doc = model('sources-steps');
  await start(page, { doc, results: plainResults(doc) });
  const edited = structuredClone(doc);
  const st = edited.scenes[0].elements.find((e) => e.id === 'a/st1')!;
  st.words = { plain: 'Neuer Titel', inline: [{ t: 'text', v: 'Neuer Titel' }] };
  const r = await call<{ ms: number; remounted: boolean }>(page, 'update', edited);
  expect(r.remounted).toBe(false);
  expect(r.ms).toBeLessThan(300);
  const i = await expectSound(page);
  expect(i.words.find((w) => w.id === 'a/st1')!.shown).toEqual(['Neuer Titel']);
});

for (const name of SMOKE)
  test(`smoke fixture ${name}: exact words at every step`, async ({ page }) => {
    const f = smoke(name);
    await start(page, { doc: f.doc, results: { [f.doc.scenes[0].id]: f.result }, libs });
    const steps = Math.max(1, f.doc.scenes[0].states);
    await expectSound(page, 'step 0');
    for (let k = 1; k < steps; k++) {
      await call(page, 'next');
      await page.waitForTimeout(300);
      await expectSound(page, `step ${k}`);
    }
    const faults = await events(page, 'fault');
    // A throwing scene is allowed here but must be reported; the words stay exact either way.
    if (faults.length) console.log(name, 'faults:', faults.map((f) => f.data.message));
  });
