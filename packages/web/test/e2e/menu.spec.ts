// spec/ui.yaml, screens.menu.inputs.
import { expect, test } from '@playwright/test';
import { cursorTo, open } from './helpers';

test('click the talk name: the menu with every action, its shortcut and current values', async ({ page }) => {
  await open(page, { fixture: '', line: '155' });
  await page.getByRole('button', { name: /every action$/ }).click();
  const menu = page.getByRole('menu', { name: 'Actions' });
  await expect(menu).toBeVisible();
  await expect(menu.locator('.gh')).toHaveText(['Talk', 'Edit', 'View', 'Scene', 'Present', 'Export', 'Settings', 'Help']);
  await expect(menu.getByRole('menuitem', { name: /Save/ })).toContainText('Ctrl S');
  await expect(menu.getByRole('menuitem', { name: /Theme/ })).toContainText('Dark');
  // The search takes typing at once, whichever way the menu opened.
  await expect(page.getByRole('searchbox', { name: 'Search actions' })).toBeFocused();
});

test('type: filters to matching actions; no match leaves an empty list with the query', async ({ page }) => {
  await open(page, { fixture: '', line: '155' });
  await page.keyboard.press('Control+K');
  await page.keyboard.type('exp');
  const items = page.getByRole('menuitem');
  await expect(items).toHaveText([/Export to PDF/, /Export to PowerPoint/, /Export to Confluence/, /Export documentation version/]);
  await expect(page.locator('.menu .foot')).toHaveText(/4 of \d+/);
  await page.keyboard.type('zzz');
  await expect(page.locator('.menu .it')).toHaveCount(0);
  await expect(page.locator('.menu .empty')).toContainText('expzzz');
});

test('arrow keys move the highlight, Enter runs the action and closes', async ({ page }) => {
  await open(page, { fixture: '', line: '155' });
  await page.keyboard.press('Control+K');
  await page.keyboard.type('the');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: /Theme/ })).toHaveAttribute('data-focused', 'true');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menu')).toHaveCount(0);
  // The tests run in the dark scheme, so Theme switches to light.
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('Esc and a click outside close it, and the focus goes back where it was', async ({ page }) => {
  await open(page, { fixture: '', line: '155' });
  await cursorTo(page, 155);
  await page.keyboard.press('Control+K');
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.getByRole('button', { name: /every action$/ }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.mouse.click(1000, 600);
  await expect(page.getByRole('menu')).toHaveCount(0);
});

test('hover a row: highlights it, no tooltip', async ({ page }) => {
  await open(page, { fixture: '', line: '155' });
  await page.keyboard.press('Control+K');
  const row = page.getByRole('menuitem', { name: /Overview/ });
  await row.hover();
  await expect(row).toHaveAttribute('data-hovered', 'true');
  await page.waitForTimeout(800);
  await expect(page.getByRole('tooltip')).toHaveCount(0);
});

test('actions not built yet are listed but off; generation actions are on', async ({ page }) => {
  await open(page, { fixture: '', line: '155' });
  await page.keyboard.press('Control+K');
  for (const name of ['Open on phone']) await expect(page.getByRole('menuitem', { name: new RegExp(name) })).toHaveAttribute('aria-disabled', 'true');
  for (const name of ['Versions', 'Final generation', 'Spend', 'Regenerate with model', 'Export to PDF', 'Export to PowerPoint']) await expect(page.getByRole('menuitem', { name: new RegExp(name) })).not.toHaveAttribute('aria-disabled', 'true');
});

test('one way in: the talk name and Ctrl+K open the same menu below the talk name, no second search control', async ({ page }) => {
  await open(page, { fixture: '', line: '155' });
  await expect(page.getByRole('button', { name: 'Search actions' })).toHaveCount(0);
  const name = (await page.getByRole('button', { name: /every action$/ }).boundingBox())!;
  for (const how of ['click', 'key'] as const) {
    if (how === 'click') await page.getByRole('button', { name: /every action$/ }).click();
    else await page.keyboard.press('Control+k');
    await expect(page.getByRole('searchbox', { name: 'Search actions' })).toBeFocused();
    const m = (await page.getByTestId('menu').boundingBox())!;
    expect(Math.abs(m.x - name.x)).toBeLessThan(8);
    expect(m.y).toBeGreaterThanOrEqual(name.y + name.height);
    await page.keyboard.press('Escape');
  }
});

test('the menu names the model and cost of what generates: Regenerate, Final generation, Models per action', async ({ page }) => {
  await open(page, { fixture: '', line: '155' });
  await page.getByRole('button', { name: /every action$/ }).click();
  const menu = page.getByRole('menu', { name: 'Actions' });
  await expect(menu.getByRole('menuitem', { name: /Regenerate scene/ })).toContainText(/Sonnet 5\.5 · ~?\$[\d.]+ (typical|\d+ runs?)/);
  await expect(menu.getByRole('menuitem', { name: /Final generation/ })).toContainText(/Opus 5\.5 · ~?\$[\d.]+ a talk · (typical|\d+ runs?)/);
  await expect(menu.getByRole('menuitem', { name: /Models per action/ })).toContainText('Haiku 5.5 · Sonnet 5.5 · Opus 5.5');
});

test('a first visit with an empty talk kept in this browser opens the example; Open example talk in the menu opens it too', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /every action$/ }).click();
  await page.getByRole('menuitem', { name: /New talk/ }).click();
  await expect.poll(() => page.evaluate(() => (window as any).pp.get().source)).toBe('');
  await page.waitForTimeout(1500);
  await page.reload();
  // The app sets window.pp once it has started; read it only after the stage is there.
  await expect(page.getByTestId('stage')).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).pp.get().name)).toBe('clocks');
  await page.getByRole('button', { name: /every action$/ }).click();
  await page.getByRole('menuitem', { name: /New talk/ }).click();
  await page.getByRole('button', { name: /every action$/ }).click();
  await page.getByRole('menuitem', { name: /Open example talk/ }).click();
  await expect.poll(() => page.evaluate(() => (window as any).pp.get().name)).toBe('clocks');
});

test('Format talk: the source is rewritten as typstyle formats it, one undo takes it back', async ({ page }) => {
  await open(page, { fixture: '', line: '155' });
  const messy = '#scene(look:   "a bar"   )[\n   #state[   Hello    world  ]\n]\n';
  await page.evaluate((m) => (window as any).pp.editor.replace(m), messy);
  await page.keyboard.press('Control+K');
  await page.getByRole('menuitem', { name: /Format talk/ }).click();
  await expect.poll(() => page.evaluate(() => (window as any).pp.get().source)).not.toBe(messy);
  const formatted = await page.evaluate(() => (window as any).pp.get().source as string);
  expect(formatted).toContain('#scene(look: "a bar")');
  expect(await page.evaluate(() => (window as any).pp.get().doc.scenes.length)).toBe(1);
  await page.evaluate(() => (window as any).pp.editor.undo());
  await expect.poll(() => page.evaluate(() => (window as any).pp.get().source)).toBe(messy);
});
