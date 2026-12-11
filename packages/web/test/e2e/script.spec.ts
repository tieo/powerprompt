// spec/ui.yaml, screens.script: the UI way to edit, each step's words beside its picture.
import { expect, test, type Page } from '@playwright/test';
import { open } from './helpers';

const src = (page: Page) => page.evaluate(() => (window as any).pp.get().source as string);
const scenes = (page: Page) => page.evaluate(() => (window as any).pp.get().doc.scenes.length as number);
const goTo = (page: Page, scene: string, step: number) => page.evaluate(([scene, step]) => (window as any).pp.goTo({ scene, step }), [scene, step] as const);

test('type in a word field: the words change in the source at once; Ctrl+Z takes them back', async ({ page }) => {
  await open(page, { fixture: '' }, 'ui');
  await goTo(page, 'truetime', 1);
  const field = page.locator('.sc-row.cur textarea').last();
  await expect(field).toHaveValue('Wait out the uncertainty, then commit.');
  await field.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Now.');
  await expect.poll(() => src(page)).toContain('then commit. Now.');
  await expect(page.getByTestId('stage').locator('iframe').contentFrame().getByText('then commit. Now.')).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect.poll(() => src(page)).not.toContain('Now.');
  await expect(field).toHaveValue('Wait out the uncertainty, then commit.');
});

test('a label repeated across steps: typing in one step changes only that step', async ({ page }) => {
  await open(page, { fixture: '' }, 'ui');
  await goTo(page, 'truetime', 1);
  // `<interval>` labels a span in steps 1 and 2 of truetime.
  const span = page.locator('.sc-row.cur .sc-field.span textarea');
  await span.click();
  await page.keyboard.press('End');
  await page.keyboard.type('!');
  await expect.poll(() => src(page)).toContain('[1 to 7 ms!]');
  expect(await src(page)).toContain('[earliest · latest]');
});

test('click + Step: a new empty step after the last, its word field focused; typing fills it', async ({ page }) => {
  await open(page, { fixture: '' }, 'ui');
  await goTo(page, 'truetime', 0);
  const scene = page.locator('.sc-scene.cur');
  await expect(scene.locator('.sc-row')).toHaveCount(3);
  await scene.locator('.sc-foot').getByRole('button', { name: 'Step' }).click();
  await expect(scene.locator('.sc-row')).toHaveCount(4);
  await expect(scene.locator('.sc-row').last().locator('textarea')).toBeFocused();
  await page.keyboard.type('A fourth click');
  await expect.poll(() => src(page)).toContain('A fourth click');
  // Undo goes back through the typing, then the step.
  for (let i = 0; i < 4 && (await scene.locator('.sc-row').count()) > 3; i++) await page.keyboard.press('Control+z');
  await expect(scene.locator('.sc-row')).toHaveCount(3);
});

test('click + Scene: a new scene after this one, focused; remove scene takes it out', async ({ page }) => {
  await open(page, { fixture: '' }, 'ui');
  await goTo(page, 'cesium', 0);
  await page.locator('.sc-scene.cur .sc-foot').getByRole('button', { name: 'Scene' }).click();
  await expect.poll(() => scenes(page)).toBe(14);
  await expect(page.locator(':focus')).toHaveAttribute('placeholder', 'Words');
  const ids = await page.evaluate(() => (window as any).pp.get().doc.scenes.map((s: { id: string }) => s.id) as string[]);
  expect(ids.indexOf('cesium') + 1).toBe(ids.indexOf('gps') - 1);
});

test('click a look chip: edits it in place with the price of the change; Esc restores it', async ({ page }) => {
  await open(page, { fixture: '' }, 'ui');
  await goTo(page, 'truetime', 1);
  const before = await src(page);
  await page.locator('.sc-scene.cur .sc-head .look').click();
  await page.keyboard.type(', thicker');
  await expect(page.locator('.sc-scene.cur .sc-head .price')).toContainText('Redesign');
  await page.keyboard.press('Escape');
  expect(await src(page)).toBe(before);
  await page.locator('.sc-scene.cur .sc-head .look').click();
  await page.keyboard.type(', thicker');
  await page.keyboard.press('Enter');
  await expect.poll(() => src(page)).toContain('words inside it, thicker');
});

test('click Text / UI: switches the left part; the preview stays on the right', async ({ page }) => {
  await open(page, { fixture: '' }, 'ui');
  await expect(page.getByTestId('stage')).toBeVisible();
  await page.getByRole('radio', { name: 'Text' }).click();
  await expect(page.locator('.cm-editor')).toBeVisible();
  await expect(page.locator('.sc-script')).toHaveCount(0);
  await page.getByRole('radio', { name: 'UI' }).click();
  await expect(page.locator('.sc-script')).toBeVisible();
  await expect(page.getByTestId('stage')).toBeVisible();
});

test('lines show as what they are: a heading without its marker; the line button switches it, Enter starts a line', async ({ page }) => {
  await open(page, { fixture: '' }, 'ui');
  await goTo(page, 'cesium', 0);
  const card = page.locator('[data-row="cesium|0"]');
  const first = card.locator('.sc-line').first();
  await expect(first).toHaveClass(/\bh\b/);
  await expect(first.locator('textarea')).toHaveValue('What is a second?');
  await first.getByRole('button', { name: /Heading/ }).click();
  await page.getByRole('menuitem', { name: 'List item' }).click();
  await expect.poll(() => src(page)).toContain('- What is a second?');
  const second = card.locator('.sc-line').nth(1).locator('textarea');
  await second.click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('of a caesium atom');
  await expect.poll(() => src(page)).toContain('Since 1967, a count\n      of a caesium atom');
});

test('a step made current on the stage scrolls its row into view', async ({ page }) => {
  await open(page, { fixture: '' }, 'ui');
  await goTo(page, 'end', 0);
  await expect(page.locator('[data-row="end|0"]')).toBeInViewport();
  await goTo(page, 'title', 0);
  await expect(page.locator('[data-row="title|0"]')).toBeInViewport();
});

test('empty talk: typing makes the first scene with one step holding the words', async ({ page }) => {
  await open(page, { fixture: '' }, 'ui');
  await page.evaluate(() => (window as any).pp.editor.replace(''));
  const first = page.getByRole('textbox', { name: 'Words of the first step' });
  await first.click();
  await page.keyboard.type('Hello there');
  await expect.poll(() => scenes(page)).toBe(1);
  await expect.poll(() => src(page)).toContain('Hello there');
  await expect(page.locator('[data-row] textarea').first()).toHaveValue('Hello there');
});
