// spec/ui.yaml: the problem popover, the regenerate menu, versions, the limit-reached update list, spend and final
// generation, each driven in the real client; runs go to a stand-in generator (?generator=fake).
import { expect, test } from '@playwright/test';
import { open, spot } from './helpers';

const state = (page: any) => page.evaluate(() => (window as any).pp.get());

test('the problem popover stays inside the stage, and Redesign scene is its primary action', async ({ page }) => {
  await open(page, { fixture: 'working,problem', generator: 'fake' });
  await page.locator('.otag', { hasText: 'Cut off' }).click();
  const pop = page.getByRole('dialog', { name: 'Cut off' });
  await expect(pop).toBeVisible();
  const p = (await pop.boundingBox())!;
  const st = (await page.getByTestId('stage').boundingBox())!;
  expect(p.y).toBeGreaterThanOrEqual(st.y);
  expect(p.y + p.height).toBeLessThanOrEqual(st.y + st.height + 0.5);
  const redesign = pop.getByRole('button', { name: 'Redesign scene' });
  await expect(redesign).toBeEnabled();
  const bg = (sel: any) => sel.evaluate((e: Element) => getComputedStyle(e).backgroundColor);
  expect(await bg(redesign)).toBe(await bg(page.getByRole('button', { name: 'Present' })));
});

test('regenerate menu: a model other than the default runs this once; Esc runs nothing', async ({ page }) => {
  await open(page, { fixture: '', line: '155', generator: 'fake', ms: '60000' });
  const chevron = page.getByRole('button', { name: 'Regenerate with a choice of scope, way and model' });
  await chevron.click();
  const menu = page.getByRole('dialog', { name: 'Regenerate' });
  await expect(menu.getByText('DEFAULT')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  expect(Object.keys((await state(page)).updates.scenes)).toEqual([]);
  await chevron.click();
  await menu.getByRole('radio', { name: /Opus 5.5/ }).click({ force: true });
  await expect(menu.getByText('This run only')).toBeVisible();
  const run = menu.getByRole('button', { name: 'Redesign with Opus 5.5' });
  await run.click();
  await expect(menu).toHaveCount(0);
  await expect.poll(async () => (await state(page)).updates.scenes.truetime).toMatchObject({ phase: 'running', way: 'redesign', model: 'claude-opus-5-5' });
  // The default stays the default.
  expect((await state(page)).settings.models.redesign).toBe('claude-sonnet-5-5');
});

test('versions: compare, restore keeps the previous current, Esc goes back to the same scene and step', async ({ page }) => {
  await open(page, { fixture: 'versions' });
  const before = await spot(page);
  await page.getByRole('button', { name: 'Versions' }).click();
  await expect(page.getByTestId('versions')).toBeVisible();
  const list = page.getByRole('listbox', { name: 'Versions of this scene' });
  await expect(list.getByRole('option')).toHaveCount(5);
  await list.getByRole('option', { name: /Redesign, Opus 5.5/ }).click();
  await page.getByRole('button', { name: 'Use this version' }).click();
  await expect(list.getByRole('option')).toHaveCount(6);
  const s = await state(page);
  expect(s.versions.gps.at(-1).restores).toBe(2);
  expect(s.results.gps.css).toContain('invert(1)');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('versions')).toHaveCount(0);
  expect(await spot(page)).toEqual(before);
});

test('limit reached: the update list with its count and estimate, run on click', async ({ page }) => {
  await open(page, { fixture: 'limit', generator: 'fake', ms: '60000' });
  await expect(page.getByTestId('limit')).toBeVisible();
  await page.getByTestId('update').click();
  const list = page.getByRole('dialog', { name: 'Changes waiting for an update' });
  await expect(list.getByRole('button', { name: /show the scene/ })).toHaveCount(2);
  await expect(list.getByRole('button', { name: /show the scene/ }).first()).toContainText(/\$0\.00\d/);
  await list.getByRole('button', { name: 'Update 2 scenes' }).click();
  await expect.poll(async () => Object.values((await state(page)).updates.scenes).map((u: any) => u.phase)).toEqual(['running', 'running']);
});

test('spend: by scene, by kind of update and by model', async ({ page }) => {
  await open(page, { fixture: '', line: '155' });
  await page.keyboard.press('Control+K');
  await page.keyboard.type('spend');
  await page.keyboard.press('Enter');
  const d = page.getByRole('dialog', { name: 'Spend' });
  await expect(d).toContainText('By scene');
  await expect(d).toContainText('Redesign');
  await expect(d).toContainText('Haiku 5.5');
});

test('final generation: every scene redesigned with the picked model, then present', async ({ page }) => {
  await open(page, { fixture: '', line: '155', generator: 'fake', ms: '1500' });
  await page.keyboard.press('Control+K');
  await page.keyboard.type('final');
  await page.keyboard.press('Enter');
  const d = page.getByRole('dialog', { name: 'Final generation' });
  await d.getByRole('button', { name: 'Generate 13 scenes with Opus 5.5' }).click();
  await expect.poll(async () => Object.values((await state(page)).updates.scenes).filter((u: any) => u.phase === 'running').length).toBe(13);
  await expect(page.getByTestId('present')).toBeVisible({ timeout: 20_000 });
  const vs = (await state(page)).versions;
  expect(vs.gps.at(-1)).toMatchObject({ model: 'claude-opus-5-5', way: 'redesign', why: 'Final generation' });
});

test('compare: one scene on two models, one after the other, each kept as a version with its model', async ({ page }) => {
  await open(page, { fixture: '', line: '155', generator: 'fake', ms: '400' });
  const before = (await state(page)).versions.truetime.length;
  await page.getByRole('button', { name: 'Regenerate with a choice of scope, way and model' }).click();
  const menu = page.getByRole('dialog', { name: 'Regenerate' });
  await menu.getByRole('button', { name: 'Compare' }).click();
  const go = menu.getByRole('button', { name: /on 0 models|on 1 models/ });
  await expect(go).toBeDisabled();
  await menu.getByRole('checkbox', { name: /Haiku 5.5/ }).check({ force: true });
  await menu.getByRole('checkbox', { name: /Opus 5.5/ }).check({ force: true });
  await menu.getByRole('button', { name: 'Redesign on 2 models' }).click();
  await expect.poll(async () => (await state(page)).versions.truetime.length, { timeout: 15_000 }).toBe(before + 2);
  const vs = (await state(page)).versions.truetime;
  expect(vs.slice(-2).map((v: { model: string }) => v.model)).toEqual(['claude-haiku-5-5', 'claude-opus-5-5']);
  expect((await state(page)).updates.scenes.truetime.phase).toBe('done');
});

test('an open popover closes when the page loses focus, so focus can go to the rest of the host window', async ({ page }) => {
  await open(page, { fixture: 'working', generator: 'fake' });
  await page.getByRole('button', { name: 'Regenerate with a choice of scope, way and model' }).click();
  const menu = page.getByRole('dialog', { name: 'Regenerate' });
  await expect(menu).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(menu).toBeHidden();
  expect((await state(page)).overlay).toBe(null);
});

test('scenes without a design show their count in the top bar, and one press designs them all', async ({ page }) => {
  await open(page, { fixture: '', generator: 'fake', ms: '60000' });
  const s = await state(page);
  const without = s.good.scenes.filter((sc: any) => !s.results[sc.id]?.html).length;
  const btn = page.getByTestId('first-designs');
  if (!without) return expect(btn).toHaveCount(0);
  await expect(btn).toContainText(String(without));
  await btn.click();
  await expect.poll(async () => Object.values((await state(page)).updates.scenes).filter((u: any) => u.phase === 'running' && u.way === 'redesign').length).toBe(without);
  await expect(btn).toHaveCount(0);
});
