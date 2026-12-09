// R45: words drawn as geometry. The scene draws glyph cells or outlines the player gives it; the player keeps the
// exact words and the check reads them back from the drawing, failing a drawing that misspells them.
import { expect, test } from '@playwright/test';
import { call, expectSound, model, start } from './harness.js';

const doc = (() => {
  const d = model('sources-steps');
  const b = d.scenes.find((s) => s.id === 'b')!;
  const st = b.elements.find((e) => e.kind === 'state')!;
  st.words = { plain: 'Entropie', inline: [{ t: 'text', v: 'Entropie' }] };
  return d;
})();
const id = doc.scenes.find((s) => s.id === 'b')!.elements.find((e) => e.kind === 'state')!.id;

const css = `#b [data-pp]{position:absolute;left:60px;top:60px;font:700 96px/1.2 "DejaVu Sans",sans-serif;opacity:0}`;
const cellsOnCanvas = `
  const g = pp.geometry('${id}', { cell: 2 });
  const c = document.createElement('canvas');
  c.width = g.width; c.height = g.height; c.dataset.ppDraws = '${id}';
  c.style.cssText = 'position:absolute;left:60px;top:300px';
  const x = c.getContext('2d'); x.fillStyle = '#7fd';
  for (const gl of g.glyphs) for (const [cx, cy] of gl.cells) x.fillRect(cx, cy, g.cell, g.cell);
  root.append(c);
`;
const outlinesInSvg = `
  const g = pp.geometry('${id}', { cell: 2 });
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('width', g.width); s.setAttribute('height', g.height); s.setAttribute('data-pp-draws', '${id}');
  s.style.cssText = 'position:absolute;left:60px;top:300px';
  for (const gl of g.glyphs) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', gl.path); p.setAttribute('fill', '#fa0');
    p.setAttribute('transform', 'translate(' + (pp.rand(gl.n) * 0) + ',0)');
    s.append(p);
  }
  root.append(s);
`;
const misspelled = (word: string) => `
  const c = document.createElement('canvas');
  c.width = 700; c.height = 140; c.dataset.ppDraws = '${id}';
  const x = c.getContext('2d'); x.font = '700 96px "DejaVu Sans", sans-serif'; x.fillStyle = '#fff';
  x.fillText('${word}', 0, 110);
  root.append(c);
`;

async function check(page: import('@playwright/test').Page, js: string) {
  await start(page, { doc, results: { b: { html: `<div data-pp="${id}"></div>`, css, js } }, start: { scene: 'b' }, playing: false });
  const r = await call<any>(page, 'checkDrawing', id);
  await expectSound(page);
  return r;
}

const SCORES: Record<string, unknown> = {};
const summary = (r: any) => ({ read: r.read, minOverlap: +Math.min(...r.glyphs.map((g: any) => g.overlap)).toFixed(2), minMargin: +Math.min(...r.glyphs.map((g: any) => g.margin)).toFixed(2) });
test.afterAll(() => console.log('drawing check scores:', JSON.stringify(SCORES)));

test('a drawing from the glyph cells passes', async ({ page }) => {
  const r = await check(page, cellsOnCanvas);
  SCORES.cells = summary(r);
  expect(r.read).toBe('Entropie');
  expect(r.text).toBe('Entropie');
  expect(r.pass).toBe(true);
});

test('a drawing from the glyph outlines passes', async ({ page }) => {
  const r = await check(page, outlinesInSvg);
  SCORES.outlines = summary(r);
  expect(r.read).toBe('Entropie');
  expect(r.pass).toBe(true);
});

test('the exact word drawn by the scene itself passes', async ({ page }) => {
  const r = await check(page, misspelled('Entropie'));
  SCORES.ownExact = summary(r);
  expect(r.read).toBe('Entropie');
  expect(Math.min(...r.glyphs.map((g: any) => g.margin))).toBeGreaterThanOrEqual(0);
  expect(r.pass).toBe(true);
});

for (const bad of ['Entrapie', 'Entropy', 'Enropie', 'Entropiee'])
  test(`a drawing that misspells the word fails: ${bad}`, async ({ page }) => {
    const r = await check(page, misspelled(bad));
    SCORES[bad] = summary(r);
    expect(r.pass).toBe(false);
    // The wrong letter is read as another letter by a clear lead, not failed by a hair.
    expect(r.read).not.toBe('Entropie');
    expect(Math.min(...r.glyphs.map((g: any) => g.margin))).toBeLessThan(-0.1);
  });
