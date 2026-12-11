// spec/ui.yaml, screens.export: every step of the chosen scenes drawn on a stage and written to a file.
import { expect, test } from '@playwright/test';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { open } from './helpers';

const OUT = process.env.PP_EXPORT_OUT;

for (const [kind, label, check] of [
  ['docs', 'Documentation page', (b: Buffer) => b.toString().includes('<h2>1. cesium</h2>') && b.toString().includes('9,192,631,770')],
  ['pdf', 'PDF', (b: Buffer) => b.subarray(0, 8).toString() === '%PDF-1.4' && /\/Count 4 /.test(b.toString('latin1'))],
  ['pptx', 'PowerPoint', (b: Buffer) => Object.keys(unzipSync(new Uint8Array(b))).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).length === 4],
  ['confluence', 'Confluence import file', (b: Buffer) => Object.keys(unzipSync(new Uint8Array(b))).filter((k) => k.startsWith('attachments/')).length === 4],
] as const) {
  test(`Export ${label}: the chosen scenes' steps, one file, nothing for the scenes left out`, async ({ page }) => {
    const errors = await open(page, { fixture: '' });
    await page.keyboard.press('Control+K');
    await page.getByRole('menuitem', { name: new RegExp(kind === 'docs' ? 'documentation version' : `Export to ${kind === 'confluence' ? 'Confluence' : label}`, 'i') }).click();
    const dlg = page.getByRole('dialog', { name: 'Export' });
    await expect(dlg).toBeVisible();
    // Only cesium (2 steps) and gps (2 steps).
    for (const box of await dlg.getByRole('checkbox').all()) {
      const name = await box.locator('xpath=ancestor::label').locator('.nm').innerText();
      if (!['cesium', 'gps'].includes(name)) await box.uncheck({ force: true });
    }
    await expect(dlg.getByRole('button', { name: /Export.*4 steps/ })).toBeVisible();
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 90_000 }), dlg.getByRole('button', { name: /Export/ }).click()]);
    const path = await download.path();
    const bytes = readFileSync(path);
    expect(bytes.length).toBeGreaterThan(1000);
    expect(check(bytes)).toBe(true);
    await expect(dlg.getByText(download.suggestedFilename())).toBeVisible();
    if (OUT) {
      mkdirSync(OUT, { recursive: true });
      writeFileSync(`${OUT}/${download.suggestedFilename()}`, bytes);
    }
    expect(errors).toEqual([]);
  });
}

test('Export: with no scene picked nothing can start', async ({ page }) => {
  await open(page, { fixture: '' });
  await page.keyboard.press('Control+K');
  await page.getByRole('menuitem', { name: /Export to PDF/ }).click();
  const dlg = page.getByRole('dialog', { name: 'Export' });
  for (const box of await dlg.getByRole('checkbox').all()) await box.uncheck({ force: true });
  await expect(dlg.getByRole('button', { name: /Export/ })).toBeDisabled();
});
