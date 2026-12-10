// spec/ui.yaml, terms.scene-move: a move to another scene animates, from the editor cursor, a click on the stage past
// the last step, and a key in present mode. Filmed from what the browser paints: the first changed frame within
// 100 ms of the input, and frames in between that show the move (y2038 and leap share the label <counter>).
//
// Timed in the full Chromium on the host's GPU, as browsers draw: the headless shell has no GPU and blends each
// frame of a view transition in software, about 40 ms a frame on a 12-thread host, which no page can bring under
// 100 ms. A host without a GPU fails the first check and says so.
import { expect, test, type Page } from '@playwright/test';
import { film, judge } from './film';
import { open, spot } from './helpers';

test.use({ channel: 'chromium', launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=gl-egl'] } });

test.beforeEach(async ({ page }) => {
  const gpu = await page.evaluate(() => {
    const c = document.createElement('canvas').getContext('webgl');
    const e = c?.getExtension('WEBGL_debug_renderer_info');
    return c ? String(c.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : c.RENDERER)) : 'none';
  });
  expect(gpu, 'GPU compositing on this host').not.toMatch(/^none$|SwiftShader|llvmpipe|softpipe/i);
});

const Y2038_LAST = '[−2,147,483,648]';
const LEAP_COUNTER = '[27 leap seconds]';

async function cursorAtText(page: Page, text: string) {
  await page.evaluate((text) => {
    const s = (window as any).pp;
    const at = (s.get().source as string).indexOf(text);
    if (at < 0) throw new Error(`no ${text} in the source`);
    s.editor.moveCursor(at);
    s.editor.focus();
  }, text);
}

async function check(page: Page, label: string, box: { x: number; y: number; width: number; height: number }, act: () => Promise<unknown>, timed = true) {
  const f = await film(page, box, act);
  const j = judge(f);
  console.log(`${label}: first change ${j.startMs} ms, ${j.between} frames under way over ${j.betweenMs} ms (noise ${f.noise.toFixed(1)}, span ${f.span.toFixed(1)})\n  ${j.line}`);
  expect(f.span, `${label}: the stage changed`).toBeGreaterThan(10);
  if (timed) expect(j.startMs, `${label}: first changed frame`).toBeLessThanOrEqual(100);
  expect(j.between, `${label}: frames under way`).toBeGreaterThanOrEqual(6);
}

/** Moves the cursor from y2038's last step to leap's second by a click on the source line, as a person does. */
async function cursorIntoLeap(page: Page, timed: boolean) {
  await open(page, { fixture: '', line: '76' });
  await cursorAtText(page, Y2038_LAST);
  await expect.poll(() => spot(page)).toEqual({ scene: 'y2038', step: 1 });
  await page.waitForTimeout(2500);
  const box = (await page.getByTestId('stage').boundingBox())!;
  const line = page.locator('.cm-line', { hasText: LEAP_COUNTER.slice(1, -1) });
  await expect(line).toBeVisible();
  const at = (await line.boundingBox())!;
  await check(page, 'cursor y2038 -> leap', box, () => page.mouse.click(at.x + 40, at.y + at.height / 2), timed);
  expect(await spot(page)).toEqual({ scene: 'leap', step: 1 });
}

test('move cursor to another scene: the move animates @timing', async ({ page }) => {
  await cursorIntoLeap(page, false);
});

// Bug mxhtkl6r-0ed3f449: the editor's mousedown runs CodeMirror and React's render of the new spot in one task
// (about 40 ms), and the stage's frame gets the move only after it ends, so the move starts 115 to 130 ms after the
// click.
test.fixme('move cursor to another scene: the move starts within 100 ms @timing', async ({ page }) => {
  await cursorIntoLeap(page, true);
});

test('click the stage past the last step: the move to the next scene animates and starts within 100 ms @timing', async ({ page }) => {
  await open(page, { fixture: '', line: '76' });
  await cursorAtText(page, Y2038_LAST);
  await expect.poll(() => spot(page)).toEqual({ scene: 'y2038', step: 1 });
  await page.waitForTimeout(2500);
  const box = (await page.getByTestId('stage').boundingBox())!;
  await check(page, 'click past y2038', box, () => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2));
  expect(await spot(page)).toEqual({ scene: 'leap', step: 0 });
});

test('present: next past the last step animates the move and starts within 100 ms @timing', async ({ page }) => {
  await open(page, { fixture: '', line: '76' });
  await cursorAtText(page, Y2038_LAST);
  await expect.poll(() => spot(page)).toEqual({ scene: 'y2038', step: 1 });
  await page.keyboard.press('Control+Enter');
  const stage = page.locator('[data-testid=present] .cur .stg');
  await expect(stage.locator('iframe')).toBeVisible();
  await expect(stage.frameLocator('iframe').locator('[data-pp-scene]')).toHaveCount(1);
  await page.waitForTimeout(2500);
  const box = (await stage.boundingBox())!;
  await check(page, 'present next past y2038', box, () => page.keyboard.press('ArrowRight'));
  expect(await spot(page)).toEqual({ scene: 'leap', step: 0 });
});
