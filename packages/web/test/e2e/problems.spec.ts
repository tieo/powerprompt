// spec/ui.yaml, screens.workspace.states.problem: the checks run on the real stage, not only on fixtures.
import { expect, test } from '@playwright/test';
import { open } from './helpers';

test('a word too long for the stage is found by the check and marked, then goes when the words are fixed', async ({ page }) => {
  await open(page, { talk: 'example' }, 'ui');
  await page.waitForTimeout(8000);
  const mine = () => page.evaluate(() => (window as any).pp.get().problems.filter((p: any) => p.scene === 'gps').length as number);
  expect(await mine()).toBe(0);
  const long = 'W'.repeat(120);
  await page.evaluate((w) => {
    const pp = (window as any).pp;
    pp.editor.replace(pp.get().source.replace('+38 µs a day', w));
  }, long);
  await expect.poll(() => page.evaluate(() => (window as any).pp.get().problems.map((p: any) => `${p.scene}:${p.kind}`)), { timeout: 30_000 }).toContain('gps:cut');
  await page.evaluate(() => (window as any).pp.goTo({ scene: 'gps', step: 1 }));
  await expect(page.locator('.sc-phase.problem').first()).toBeVisible();
  await page.evaluate(() => {
    const pp = (window as any).pp;
    pp.editor.replace(pp.get().source.replace('W'.repeat(120), '+38 µs a day'));
  });
  await expect.poll(mine, { timeout: 30_000 }).toBe(0);
});

test('the example talk: only text that really runs off the stage is reported, none for words of other steps', async ({ page }) => {
  await open(page, { talk: 'example' });
  await page.waitForTimeout(15_000);
  const found = await page.evaluate(() => (window as any).pp.get().problems.map((p: any) => ({ scene: p.scene, kind: p.kind })));
  expect(found.length).toBeGreaterThan(0);
  expect(found.filter((p: { kind: string }) => p.kind === 'missing')).toEqual([]);
});
