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
  for (const name of ['Export to PDF', 'Open on phone']) await expect(page.getByRole('menuitem', { name: new RegExp(name) })).toHaveAttribute('aria-disabled', 'true');
  for (const name of ['Versions', 'Final generation', 'Spend', 'Regenerate with model']) await expect(page.getByRole('menuitem', { name: new RegExp(name) })).not.toHaveAttribute('aria-disabled', 'true');
});

test('click Search actions or Ctrl+K: the panel opens over that button, one search field on screen', async ({ page }) => {
  await open(page, { fixture: '', line: '155' });
  const btn = page.getByRole('button', { name: 'Search actions' });
  const b = (await btn.boundingBox())!;
  for (const how of ['click', 'key'] as const) {
    if (how === 'click') await btn.click();
    else await page.keyboard.press('Control+k');
    const field = page.getByRole('searchbox', { name: 'Search actions' });
    await expect(field).toBeFocused();
    const f = (await page.getByTestId('menu').locator('.q').boundingBox())!;
    // The search field's whole box (icon, input, key hint) covers the button it came from, and the button is not left showing beside it.
    expect(f.x).toBeLessThanOrEqual(b.x + 1);
    expect(f.x + f.width).toBeGreaterThanOrEqual(b.x + b.width - 1);
    expect(Math.abs(f.y + f.height / 2 - (b.y + b.height / 2))).toBeLessThan(12);
    await expect(btn).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(btn).toBeVisible();
  }
});

test('click the talk name: the menu drops from it, and the top bar search is not shown beside it', async ({ page }) => {
  await open(page, { fixture: '', line: '155' });
  await page.getByRole('button', { name: /every action$/ }).click();
  await expect(page.getByRole('searchbox', { name: 'Search actions' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Search actions' })).toBeHidden();
});
