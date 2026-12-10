// The folder-link inputs of spec/ui.yaml: a talk linked to a folder stays synced with it both ways.
// The folder picker answers with a folder in the origin private file system, which the tests read and write the way
// another editor would. Permission works as Chromium's does for a folder kept from an earlier visit: granted once
// asked in this page load, "prompt" again after a reload.
import { expect, test, type Page } from '@playwright/test';
import { open, stageFrame } from './helpers';

async function stubFolder(page: Page, { observer = true } = {}) {
  await page.addInitScript((observer) => {
    const w = window as any;
    if (!observer) delete w.FileSystemObserver;
    const P = w.FileSystemHandle.prototype;
    P.queryPermission = async () => (w.granted ? 'granted' : 'prompt');
    P.requestPermission = async () => {
      if (localStorage.getItem('deny')) return 'denied';
      w.granted = true;
      return 'granted';
    };
    w.showDirectoryPicker = async () => {
      const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('talk', { create: true });
      w.granted = true;
      w.picked = (w.picked ?? 0) + 1;
      return d;
    };
    // Every file the app opens for writing, by name; `full` refuses writes the way a full disk does.
    const F = w.FileSystemFileHandle.prototype;
    const create = F.createWritable;
    F.createWritable = function (this: FileSystemFileHandle, ...a: unknown[]) {
      if (w.full) return Promise.reject(new DOMException('The disk is full.', 'QuotaExceededError'));
      (w.writes ??= []).push(this.name);
      return create.apply(this, a);
    };
  }, observer);
}

const folder = (page: Page) => page.getByTestId('folder');
const source = (page: Page) => page.evaluate(() => (window as any).pp.get().source as string);

/** <name>.typ as the folder holds it; null where it is not there (or is being written: a writer's file reads after close). */
const readTyp = (page: Page, name = 'clocks.typ') =>
  page.evaluate(async (n) => {
    try {
      const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('talk');
      return await (await (await d.getFileHandle(n)).getFile()).text();
    } catch {
      return null;
    }
  }, name);

/** Another editor saving <name>.typ; not counted among the app's writes. */
const writeTyp = (page: Page, text: string, name = 'clocks.typ') =>
  page.evaluate(
    async ([t, n]) => {
      const w = window as any;
      const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('talk');
      const f = await (await d.getFileHandle(n, { create: true })).createWritable();
      await f.write(t);
      await f.close();
      w.writes.pop();
    },
    [text, name],
  );

/** Puts the cursor at the start of the first occurrence of `text`. */
const cursorAtText = (page: Page, text: string) =>
  page.evaluate((t) => {
    const s = (window as any).pp;
    s.editor.moveCursor(s.get().source.indexOf(t));
    s.editor.focus();
  }, text);

async function link(page: Page) {
  await cursorAtText(page, 'Every clock lies.');
  await page.keyboard.press('Control+S');
  await expect(folder(page)).toHaveAttribute('data-phase', 'synced');
  await expect.poll(() => readTyp(page)).toContain('Every clock lies.');
}

/** console.error lines, which every failure of the folder writes. */
function errors(page: Page) {
  const out: string[] = [];
  page.on('console', (m) => m.type() === 'error' && out.push(m.text()));
  return out;
}

test('type: writing at once, then the folder holds the change about 1 s later, only the files that changed, no Ctrl+S', async ({ page }) => {
  await stubFolder(page);
  await open(page, { talk: 'example' });
  await link(page);
  await page.evaluate(() => ((window as any).writes = []));
  await cursorAtText(page, 'Every clock lies');
  await page.keyboard.type('Auto ');
  await expect(folder(page)).toHaveAttribute('data-phase', 'writing');
  await expect.poll(() => readTyp(page)).toMatch(/Auto +Every clock lies\./);
  await expect(folder(page)).toHaveAttribute('data-phase', 'synced');
  expect(await page.evaluate(() => (window as any).pp.get().dirty)).toBe(false);
  // The source, and the spend record of the word swap it made; no scene's versions.
  const writes: string[] = await page.evaluate(() => (window as any).writes);
  expect(writes).toContain('clocks.typ');
  expect(writes.filter((w) => w !== 'clocks.typ' && w !== 'runs.json')).toEqual([]);
  expect(await page.evaluate(() => (window as any).picked)).toBe(1);
});

for (const observer of [true, false])
  test(`<name>.typ changed outside reaches the editor, cursor kept, Ctrl+Z brings the text before back (${observer ? 'reported by the browser' : 'checked every 2 s'})`, async ({
    page,
  }) => {
    await stubFolder(page, { observer });
    await open(page, { talk: 'example' });
    if (observer) test.skip(!(await page.evaluate(() => 'FileSystemObserver' in window)), 'this Chromium has no FileSystemObserver');
    await link(page);
    await cursorAtText(page, 'Every clock lies');
    const at = await page.evaluate(() => (window as any).pp.get().cursor);
    const before = (await readTyp(page))!;
    await writeTyp(page, before.replace('Every clock lies.', 'Every clock lies outside.'));
    await expect.poll(() => source(page), { timeout: observer ? 1500 : 4000 }).toContain('Every clock lies outside.');
    expect(await page.evaluate(() => (window as any).pp.get().cursor)).toBe(at);
    await expect(stageFrame(page).getByText('Every clock lies outside.')).toBeVisible();
    await expect(folder(page)).toHaveAttribute('data-phase', 'synced');
    expect(await page.evaluate(() => (window as any).pp.get().dirty)).toBe(false);
    // Undo is an edit like any other: the folder takes it back.
    await page.keyboard.press('Control+Z');
    await expect.poll(() => source(page)).not.toContain('Every clock lies outside.');
    await expect.poll(() => readTyp(page)).toBe(before);
  });

test('changed in the folder and in the editor: conflict, nothing written, then either side wins', async ({ page }) => {
  await stubFolder(page);
  const logged = errors(page);
  await open(page, { talk: 'example' });
  await link(page);
  await cursorAtText(page, 'Every clock lies');
  const original = (await readTyp(page))!;
  await page.keyboard.type('Mine ');
  await expect.poll(() => source(page)).toContain('Mine Every clock lies.');
  await writeTyp(page, original.replace('Every clock lies.', 'Every clock lies theirs.'));
  await expect(folder(page)).toHaveAttribute('data-phase', 'conflict', { timeout: 4000 });
  // Held: past the write delay and a check, the file is still theirs and the editor still mine.
  await page.waitForTimeout(2500);
  expect(await readTyp(page)).toContain('Every clock lies theirs.');
  expect(await source(page)).toContain('Mine Every clock lies.');

  await folder(page).click();
  const pop = page.getByRole('dialog', { name: 'Folder talk' });
  await expect(pop).toContainText('Changed in both');
  await pop.getByRole('button', { name: "Load the file's version" }).click();
  await expect.poll(() => source(page)).toContain('Every clock lies theirs.');
  expect(await source(page)).not.toContain('Mine ');
  await expect(folder(page)).toHaveAttribute('data-phase', 'synced');

  await cursorAtText(page, 'Every clock lies');
  await page.keyboard.type('Again ');
  await expect.poll(() => source(page)).toContain('Again Every clock lies theirs.');
  await writeTyp(page, (await readTyp(page))!.replace('Every clock lies theirs.', 'Every clock lies theirs too.'));
  await expect(folder(page)).toHaveAttribute('data-phase', 'conflict', { timeout: 4000 });
  await folder(page).click();
  await pop.getByRole('button', { name: 'Keep this version' }).click();
  await expect.poll(() => readTyp(page)).toContain('Again Every clock lies theirs.');
  await expect(folder(page)).toHaveAttribute('data-phase', 'synced');
  expect(logged.filter((l) => l.includes('folder sync'))).toEqual([]);
});

test('reload: Reconnect folder, refused shows no permission, allowed writes what was typed meanwhile', async ({ page }) => {
  await stubFolder(page);
  await open(page, {});
  await link(page);
  // The session (with the folder) is kept in this browser 1 s after the last change.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<boolean>((resolve) => {
            const r = indexedDB.open('powerprompt');
            r.onsuccess = () => {
              const g = r.result.transaction('session').objectStore('session').get('last');
              g.onsuccess = () => resolve(!!g.result?.folder && !!g.result?.synced);
            };
          }),
      ),
    )
    .toBe(true);
  await page.reload();
  await expect(page.locator('[data-testid=stage][data-ready]')).toBeVisible({ timeout: 15_000 });
  const reconnect = page.getByRole('button', { name: /Reconnect folder/ });
  await expect(reconnect).toBeVisible();
  await cursorAtText(page, 'Every clock lies.');
  await page.keyboard.type('Later ');
  await page.waitForTimeout(1500);
  expect(await readTyp(page)).not.toContain('Later ');

  await page.evaluate(() => localStorage.setItem('deny', '1'));
  await reconnect.click();
  await expect(folder(page)).toHaveAttribute('data-phase', 'failed');
  await folder(page).click();
  const pop = page.getByRole('dialog', { name: 'Folder talk' });
  await expect(pop).toContainText('No permission');
  await page.evaluate(() => localStorage.removeItem('deny'));
  await pop.getByRole('button', { name: 'Try again' }).click();
  await expect(folder(page)).toHaveAttribute('data-phase', 'synced');
  await expect.poll(() => readTyp(page)).toContain('Later Every clock lies.');
});

test('a deleted <name>.typ, a full disk and a moved folder each show as failed, logged, with a way back', async ({ page }) => {
  await stubFolder(page);
  const logged = errors(page);
  await open(page, { talk: 'example' });
  await link(page);
  const pop = page.getByRole('dialog', { name: 'Folder talk' });

  await page.evaluate(async () => (await (await navigator.storage.getDirectory()).getDirectoryHandle('talk')).removeEntry('clocks.typ'));
  await expect(folder(page)).toHaveAttribute('data-phase', 'failed', { timeout: 4000 });
  await folder(page).click();
  await expect(pop).toContainText('clocks.typ deleted');
  await pop.getByRole('button', { name: 'Write it again' }).click();
  await expect(folder(page)).toHaveAttribute('data-phase', 'synced');
  await expect.poll(() => readTyp(page)).toContain('Every clock lies.');
  // Deleted and written anew outside (some editors save that way): synced again by itself.
  const kept = (await readTyp(page))!;
  await page.evaluate(async () => (await (await navigator.storage.getDirectory()).getDirectoryHandle('talk')).removeEntry('clocks.typ'));
  await expect(folder(page)).toHaveAttribute('data-phase', 'failed', { timeout: 4000 });
  await writeTyp(page, kept);
  await expect(folder(page)).toHaveAttribute('data-phase', 'synced', { timeout: 4000 });

  await page.evaluate(() => ((window as any).full = true));
  await cursorAtText(page, 'Every clock lies');
  await page.keyboard.type('Full ');
  await expect(folder(page)).toHaveAttribute('data-phase', 'failed');
  await folder(page).click();
  await expect(pop).toContainText('The disk is full.');
  await page.evaluate(() => ((window as any).full = false));
  await pop.getByRole('button', { name: 'Try again' }).click();
  await expect(folder(page)).toHaveAttribute('data-phase', 'synced');
  await expect.poll(() => readTyp(page)).toContain('Full Every clock lies.');

  await page.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry('talk', { recursive: true }));
  await expect(folder(page)).toHaveAttribute('aria-label', 'talk: not written', { timeout: 4000 });
  await folder(page).click();
  await expect(pop).toContainText('Folder moved or deleted', { timeout: 5000 });
  await pop.getByRole('button', { name: 'Choose another folder' }).click();
  await expect(folder(page)).toHaveAttribute('data-phase', 'synced');
  await expect.poll(() => readTyp(page)).toContain('Full Every clock lies.');

  expect(logged.filter((l) => l.includes('folder sync')).length).toBeGreaterThanOrEqual(3);
});

test('Unlink folder: the item goes, typing writes nothing, Ctrl+S asks for a folder again; one holding other text is a conflict', async ({ page }) => {
  await stubFolder(page);
  await open(page, { talk: 'example' });
  await link(page);
  await folder(page).click();
  await page.getByRole('dialog', { name: 'Folder talk' }).getByRole('button', { name: 'Unlink folder' }).click();
  await expect(folder(page)).toHaveCount(0);
  await cursorAtText(page, 'Every clock lies');
  await page.keyboard.type('Gone ');
  await page.waitForTimeout(1500);
  expect(await readTyp(page)).not.toContain('Gone ');
  await page.keyboard.press('Control+S');
  await expect(folder(page)).toHaveAttribute('data-phase', 'conflict');
  expect(await page.evaluate(() => (window as any).picked)).toBe(2);
  expect(await readTyp(page)).not.toContain('Gone ');
});

test('Esc in the folder popover closes it, focus back on the item', async ({ page }) => {
  await stubFolder(page);
  await open(page, { talk: 'example' });
  await link(page);
  await folder(page).click();
  await expect(page.getByRole('dialog', { name: 'Folder talk' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Folder talk' })).toHaveCount(0);
  await expect(folder(page)).toBeFocused();
});
