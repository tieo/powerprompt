import { expect, type Page } from '@playwright/test';

/** Opens the client on a fixture (or the stored talk with `{ talk: 'example' }`) and waits for the stage. */
export async function open(page: Page, query: Record<string, string> = { fixture: '' }, edit: 'text' | 'ui' = 'text') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // The tests of the source editor edit as Text; the script's own tests open in UI.
  await page.addInitScript((m) => {
    // Init scripts run in every frame; the player's frames are sandboxed without storage.
    if (window.top !== window) return;
    const k = 'powerprompt.settings';
    const v = JSON.parse(localStorage.getItem(k) ?? '{}');
    localStorage.setItem(k, JSON.stringify({ ...v, editMode: m }));
  }, edit);
  await page.goto('./?' + new URLSearchParams(query).toString());
  await expect(page.getByTestId('stage')).toBeVisible();
  // The stage's player has started; until then a move waits for it, which the timing checks are not about.
  await expect(page.locator('[data-testid=stage][data-ready]')).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => page.evaluate(() => (window as any).pp.get().spot !== null)).toBe(true);
  return errors;
}

export const spot = (page: Page) => page.evaluate(() => (window as any).pp.get().spot as { scene: string; step: number });
export const cursorLine = (page: Page) =>
  page.evaluate(() => {
    const s = (window as any).pp.get();
    return s.source.slice(0, s.cursor).split('\n').length as number;
  });

/** Clicks into the editor at the start of a 1-based source line. */
export async function cursorTo(page: Page, line: number, col = 0) {
  await page.evaluate(
    ([line, col]) => {
      const s = (window as any).pp;
      const src: string = s.get().source;
      const at = src.split('\n').slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0) + col;
      s.editor.moveCursor(at);
      s.editor.focus();
    },
    [line, col],
  );
}

/** The stage's player frame. */
export function stageFrame(page: Page) {
  return page.getByTestId('stage').frameLocator('iframe');
}
