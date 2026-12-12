// spec/ui.yaml, screens.workspace.inputs: each input fired in the real client, its result checked as listed.
import { expect, test } from '@playwright/test';
import { cursorLine, cursorTo, open, spot, stageFrame } from './helpers';

const TRUETIME_TEXT = 156; // "Wait out the uncertainty, then commit." in truetime step 2

test('a held acknowledgement measures the edit it belongs to after a later edit', async ({ page }) => {
  await page.addInitScript(() => {
    if (window !== top) return;
    const w = window as any;
    const held: MessageEvent[] = [];
    const hold = (e: MessageEvent) => {
      const frame = document.querySelector<HTMLIFrameElement>('[data-testid=stage] iframe');
      if (e.source !== frame?.contentWindow || typeof e.data?.value?.remounted !== 'boolean') return;
      e.stopImmediatePropagation();
      held.push(e);
    };
    window.addEventListener('message', hold, true);
    w.held = held;
    w.release = () => {
      window.removeEventListener('message', hold, true);
      for (const e of held) window.dispatchEvent(new MessageEvent('message', { source: e.source, data: e.data }));
    };
  });
  await open(page, { fixture: '', line: String(TRUETIME_TEXT) });
  await cursorTo(page, TRUETIME_TEXT);
  await page.keyboard.press('End');
  await page.keyboard.type('a');
  await page.waitForFunction(() => (window as any).held.length === 1);
  const first = await page.evaluate(() => (window as any).pp.editAt);
  await page.keyboard.type('b');
  await page.waitForFunction(() => (window as any).held.length === 2);
  const lowerBound = await page.evaluate((start) => {
    const elapsed = performance.now() - start;
    (window as any).release();
    return elapsed;
  }, first);
  const swaps = await page.evaluate(() => (window as any).pp.metrics.swapMs);
  expect(swaps).toHaveLength(2);
  expect(swaps[0]).toBeGreaterThanOrEqual(lowerBound);
  expect(swaps[0]).toBeGreaterThan(swaps[1]);
});

test('a cursor move while the preview loads reaches the actual slide', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/player-frame.html', async (route) => {
    await gate;
    await route.continue();
  });
  try {
    await page.goto('./?fixture=&line=1', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('stage').locator('iframe').waitFor({ state: 'attached' });
    await expect(page.locator('.pv iframe')).toHaveCount(1);
    await page.evaluate(() => {
      const store = (window as any).pp;
      store.goTo({ scene: 'truetime', step: 1 });
    });
    await expect(page.getByTestId('stage')).toHaveAttribute('aria-label', 'Scene truetime, step 2');
  } finally {
    release();
  }
  await expect(stageFrame(page).locator('#truetime[data-step="1"] [data-pp="truetime/t2"]')).toContainText('Wait out');
  expect(await spot(page)).toEqual({ scene: 'truetime', step: 1 });
});

test('resizing keeps the same live slide visible even in a short landscape window', async ({ page }) => {
  await open(page, { fixture: '', line: String(TRUETIME_TEXT) });
  const stage = page.getByTestId('stage');
  const player = await stage.locator('iframe').elementHandle();
  // A host can resize its pane more than once before React sees the next ResizeObserver delivery.
  const fitsDuringResize = await stage.evaluate((el) => {
    const pane = el.parentElement!;
    pane.style.width = '230px';
    pane.style.height = '150px';
    const slide = el.getBoundingClientRect();
    const box = pane.getBoundingClientRect();
    pane.style.removeProperty('width');
    pane.style.removeProperty('height');
    return slide.width > 0 && slide.left >= box.left && slide.right <= box.right && slide.bottom <= box.bottom;
  });
  expect(fitsDuringResize).toBe(true);
  const cdp = await page.context().newCDPSession(page);
  for (const pageScaleFactor of [1.5, 2, 1]) {
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor });
    await expect.poll(() => page.evaluate(() => visualViewport?.scale)).toBeCloseTo(pageScaleFactor);
    await expect(stageFrame(page).locator('#truetime[data-step="1"]')).toBeVisible();
  }
  await cdp.detach();
  for (const [width, height] of [[640, 360], [390, 844], [800, 430], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => stage.evaluate((el) => {
      const slide = el.getBoundingClientRect();
      const pane = el.parentElement!.getBoundingClientRect();
      return slide.width >= 180 && slide.left >= pane.left && slide.right <= pane.right &&
        slide.bottom <= pane.bottom && Math.abs(slide.height - slide.width * 9 / 16) < 1;
    })).toBe(true);
    expect(await player!.evaluate((el) => el.isConnected)).toBe(true);
    await expect(stageFrame(page).getByText('Wait out the uncertainty, then commit.')).toBeVisible();
    expect(await spot(page)).toEqual({ scene: 'truetime', step: 1 });
  }
});

test('invalid words keep the current step and cursor through recovery', async ({ page }) => {
  await open(page, { fixture: '', line: String(TRUETIME_TEXT) });
  await cursorTo(page, TRUETIME_TEXT, 6);
  await page.keyboard.press('End');
  const at = await page.evaluate(() => (window as any).pp.get().cursor);
  const invalid = '#box[unknown]';
  await page.keyboard.insertText(invalid);
  await page.waitForFunction(() => (window as any).pp.get().errors.length > 0);
  expect(await spot(page)).toEqual({ scene: 'truetime', step: 1 });
  expect(await page.evaluate(() => (window as any).pp.get().cursor)).toBe(at + invalid.length);
  await page.keyboard.press('ArrowLeft');
  expect(await spot(page)).toEqual({ scene: 'truetime', step: 1 });
  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => !(window as any).pp.get().errors.length);
  await expect(stageFrame(page).locator('#truetime[data-step="1"] [data-pp="truetime/t2"]')).toContainText('Wait out');
  expect(await spot(page)).toEqual({ scene: 'truetime', step: 1 });
});

test('type in editor: parsed within 50 ms, words on the stage within 100 ms @timing', async ({ page }) => {
  await open(page, { fixture: '', line: String(TRUETIME_TEXT) });
  await cursorTo(page, TRUETIME_TEXT, 4);
  await expect(stageFrame(page).getByText('Wait out the uncertainty, then commit.')).toBeVisible();
  await page.keyboard.press('End');
  await page.keyboard.press('Backspace');
  await page.keyboard.type(' now!');
  await expect(stageFrame(page).getByText('then commit now!')).toBeVisible();
  const m = await page.evaluate(() => (window as any).pp.metrics);
  console.log(`parse ${m.parseMs.map(Math.round)} ms, words on stage ${m.swapMs.map(Math.round)} ms`);
  expect(Math.max(...m.parseMs)).toBeLessThan(50);
  expect(m.swapMs.length).toBeGreaterThan(0);
  expect(Math.max(...m.swapMs)).toBeLessThan(100);
  // A word swap needs no model.
  expect(await page.evaluate(() => Object.keys((window as any).pp.get().updates.scenes))).toEqual([]);
});

test('type in editor: a look change marks its scene at once and starts its update 2 s after typing stops', async ({ page }) => {
  await open(page, { fixture: '', line: '149', generator: 'fake', ms: '4000' });
  await cursorTo(page, 149, 60);
  await page.keyboard.type(' red');
  const typedAt = Date.now();
  // At once: out of date, scheduled.
  await expect(page.getByTestId('update-chip')).toContainText('Patch in');
  await expect(page.locator('.pp-gut .rl.stale').first()).toBeVisible();
  await expect(page.getByTestId('update-chip')).toContainText(/Patch\s*\d+ s/, { timeout: 10_000 });
  expect(Date.now() - typedAt).toBeGreaterThan(1900);
  await expect(page.getByTestId('activity')).toBeVisible();
  // Done: the chip goes, the round counts it.
  await expect(page.getByTestId('update-chip')).toHaveCount(0, { timeout: 8000 });
});

test('type again in a scene that is updating: its run is cancelled and restarts 2 s after typing stops', async ({ page }) => {
  await open(page, { fixture: '', line: '149', generator: 'fake', ms: '8000' });
  await cursorTo(page, 149, 60);
  await page.keyboard.type(' red');
  await expect(page.getByTestId('update-chip')).toContainText(/Patch\s*\d+ s/, { timeout: 10_000 });
  await page.keyboard.type('der');
  await expect(page.getByTestId('update-chip')).toContainText('Patch in');
  await expect(page.getByTestId('update-chip')).toContainText('Restarted', { timeout: 10_000 });
});

test('move cursor: the stage shows the scene and step under it within 100 ms @timing', async ({ page }) => {
  await open(page, { fixture: '', line: '150' });
  await cursorTo(page, 150);
  expect(await spot(page)).toEqual({ scene: 'truetime', step: 0 });
  // Down to line 154, the second #state; how many presses that takes depends on where the host's font wraps line 152.
  for (let i = 0; i < 8 && (await cursorLine(page)) < 154; i++) await page.keyboard.press('ArrowDown');
  expect(await cursorLine(page)).toBe(154);
  await expect(page.getByTestId('stage')).toHaveAttribute('aria-label', 'Scene truetime, step 2');
  await expect(page.locator('.strip .th.on')).toHaveAccessibleName('Step 2');
  // The player stood on each new step within 100 ms of the cursor reaching it.
  await expect.poll(() => page.evaluate(() => (window as any).pp.metrics.moveMs.length)).toBeGreaterThan(0);
  const ms: number[] = await page.evaluate(() => (window as any).pp.metrics.moveMs);
  const split = await page.evaluate(() => (window as any).pp.metrics.moveSplit);
  console.log('player cost', JSON.stringify(await page.evaluate(() => (window as any).pp.metrics.moveCost)));
  console.log(`stage reached the cursor after ${ms.map(Math.round)} ms (${split.map((x: any) => `render ${Math.round(x.render)} + player ${Math.round(x.player)}`).join(', ')})`);
  expect(Math.max(...ms)).toBeLessThan(100);
});

test('select text in editor: the stage follows the selection start', async ({ page }) => {
  await open(page, { fixture: '', line: '42' });
  await cursorTo(page, 42);
  await page.keyboard.down('Shift');
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowUp');
  await page.keyboard.up('Shift');
  expect(await spot(page)).toEqual({ scene: 'gps', step: 0 });
});

test('paste in editor: as typing', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, { fixture: '', line: String(TRUETIME_TEXT) });
  await cursorTo(page, TRUETIME_TEXT, 4);
  await page.evaluate(() => navigator.clipboard.writeText('Pasted words. '));
  await page.keyboard.press('Control+V');
  await expect(stageFrame(page).getByText('Pasted words.', { exact: false })).toBeVisible();
});

test('Ctrl+Z and Ctrl+Shift+Z: undo and redo, the stage follows', async ({ page }) => {
  await open(page, { fixture: '', line: String(TRUETIME_TEXT) });
  await cursorTo(page, TRUETIME_TEXT, 4);
  await page.keyboard.type('Really ');
  await expect(stageFrame(page).getByText('Really Wait out', { exact: false })).toBeVisible();
  await page.keyboard.press('Control+Z');
  await expect(stageFrame(page).getByText('Really', { exact: false })).toHaveCount(0);
  await page.keyboard.press('Control+Shift+Z');
  await expect(stageFrame(page).getByText('Really Wait out', { exact: false })).toBeVisible();
});

test('Ctrl+K opens the menu with its search focused; Alt+O the overview; Ctrl+Enter presents from here', async ({ page }) => {
  await open(page, { fixture: '', line: '155' });
  await cursorTo(page, 155);
  await page.keyboard.press('Control+K');
  await expect(page.getByRole('searchbox', { name: 'Search actions' })).toBeFocused();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Alt+O');
  await expect(page.getByTestId('overview')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('overview')).toHaveCount(0);
  await cursorTo(page, 155);
  await page.keyboard.press('Control+Enter');
  await expect(page.getByTestId('present')).toBeVisible();
  await expect(page.getByTestId('present')).toContainText('step 2 of 3');
});

test('Esc in editor: nothing, on purpose', async ({ page }) => {
  await open(page, { fixture: '', line: '155' });
  await cursorTo(page, 155);
  const before = await page.evaluate(() => JSON.stringify({ ...(window as any).pp.get(), doc: 0, good: 0 }));
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => JSON.stringify({ ...(window as any).pp.get(), doc: 0, good: 0 }))).toBe(before);
  await expect(page.locator('.cm-content')).toBeFocused();
});

test('click stage: next step, the cursor moves to its #state', async ({ page }) => {
  await open(page, { fixture: '', line: '150' });
  await cursorTo(page, 150);
  await page.getByTestId('stage').click({ position: { x: 300, y: 200 } });
  await expect.poll(() => spot(page)).toEqual({ scene: 'truetime', step: 1 });
  expect(await cursorLine(page)).toBe(154);
  // Keys now go to the stage around the frame.
  await expect(page.getByTestId('stage')).toBeFocused();
});

test('click step thumbnail: that step, the cursor on its #state', async ({ page }) => {
  await open(page, { fixture: '', line: '150' });
  await page.getByRole('button', { name: 'Step 3' }).click();
  await expect.poll(() => spot(page)).toEqual({ scene: 'truetime', step: 2 });
  expect(await cursorLine(page)).toBe(158);
});

test('click neighbouring scene: it shows, the cursor on its #scene line', async ({ page }) => {
  await open(page, { fixture: '', line: '150' });
  await page.getByRole('button', { name: 'Scene 11, ntp' }).click();
  await expect.poll(() => spot(page)).toEqual({ scene: 'ntp', step: 0 });
  expect(await cursorLine(page)).toBe(164);
});

test('wheel on stage: nothing, on purpose', async ({ page }) => {
  await open(page, { fixture: '', line: '150' });
  const before = await spot(page);
  await page.getByTestId('stage').hover();
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(300);
  expect(await spot(page)).toEqual(before);
  expect(await page.locator('.pv').evaluate((e) => e.scrollTop)).toBe(0);
});

test('arrows and space on the focused stage: next and previous step, past the last step the next scene', async ({ page }) => {
  await open(page, { fixture: '', line: '158' });
  await page.getByTestId('stage').focus();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => spot(page)).toEqual({ scene: 'truetime', step: 1 });
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press(' ');
  await expect.poll(() => spot(page)).toEqual({ scene: 'ntp', step: 0 });
});

test('click the scene name: the scene list, filterable, Enter jumps', async ({ page }) => {
  await open(page, { fixture: '', line: '150' });
  await page.getByRole('button', { name: /all scenes$/ }).click();
  await page.keyboard.type('leap-e');
  await expect(page.getByRole('option')).toHaveCount(1);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect.poll(() => spot(page)).toEqual({ scene: 'leap-end', step: 0 });
});

test('first visit: the example talk with its finished scenes, on the stage at once', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('stage')).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).pp.get().name)).toBe('clocks');
  await expect.poll(() => page.evaluate(() => Object.keys((window as any).pp.get().results).length)).toBeGreaterThan(10);
});

test('first run on a host that answers at v1/: its models are taken without asking, one per action', async ({ page }) => {
  await page.route('**/v1/models', (r) =>
    r.fulfill({ json: { data: ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5', 'gpt-6-sol'].map((id) => ({ id })) } }),
  );
  await page.goto('./?fixture=fresh');
  await expect(page.getByRole('heading', { name: 'Connect a model' })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => (window as any).pp.get().settings)).toMatchObject({
    endpoint: 'v1',
    models: { patch: 'claude-haiku-5-5', redesign: 'claude-sonnet-5-5', final: 'claude-opus-5-5' },
  });
  await expect(page.getByTestId('setup')).toHaveCount(0);
});

test('without an endpoint Regenerate and its model menu stay off', async ({ page }) => {
  await page.goto('./?fixture=fresh');
  await expect(page.getByTestId('setup')).toBeVisible();
  await page.evaluate(() => (window as any).pp.edit('#scene[\n  #state[One]\n]', 0));
  await expect(page.getByTestId('stage')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Regenerate', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Regenerate with a choice of scope, way and model' })).toBeDisabled();
});

test('click Regenerate: redesigns the scene', async ({ page }) => {
  await open(page, { fixture: '', line: '150', generator: 'fake', ms: '5000' });
  await page.getByRole('button', { name: 'Regenerate', exact: true }).click();
  await expect(page.getByTestId('update-chip')).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).pp.get().updates.scenes.truetime?.way)).toBe('redesign');
});

test('click the update chip: its details, with Cancel', async ({ page }) => {
  await open(page, { fixture: 'working', line: '166' });
  await page.getByRole('button', { name: 'Update details' }).click();
  const d = page.getByRole('dialog', { name: 'Update details' });
  await expect(d).toContainText('Haiku 5.5');
  await expect(d).toContainText('Elapsed');
  await d.getByRole('button', { name: 'Cancel' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).pp.get().updates.scenes.ntp.phase)).toBe('stale');
});

test('click a problem mark: the problem popover; its chip in the source opens the same', async ({ page }) => {
  await open(page, { fixture: 'problem' });
  await page.locator('.otag', { hasText: 'Cut off' }).click();
  const pop = page.getByRole('dialog', { name: 'Cut off' });
  await expect(pop).toContainText('33 of 47 letters visible');
  await expect(pop.getByRole('button', { name: 'Redesign scene' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pop).toHaveCount(0);
  await page.locator('.lchip', { hasText: 'not in the source' }).click();
  await expect(page.getByRole('dialog', { name: '“-7” not in the source' })).toBeVisible();
  await page.getByRole('button', { name: 'Ignore' }).click();
  await expect(page.locator('.otag', { hasText: 'not in the source' })).toHaveCount(0);
});

test('hover a problem mark: its element on the stage and its source line light up', async ({ page }) => {
  await open(page, { fixture: 'problem' });
  await page.locator('.otag', { hasText: 'Cut off' }).hover();
  await expect(page.locator('.obox.lit')).toBeVisible();
  await expect(page.locator('.cm-line.pp-lit')).toHaveCount(1);
});

test('drag the split: both resize, the stage keeps 16:9, the width is kept', async ({ page }) => {
  await open(page, { talk: 'example' });
  const box = (await page.locator('.split-h').boundingBox())!;
  await page.mouse.move(box.x, box.y + 300);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 300, { steps: 5 });
  await page.mouse.up();
  const ed = await page.locator('.ed').evaluate((e) => e.getBoundingClientRect().width);
  expect(Math.abs(ed - 624)).toBeLessThan(3);
  const st = (await page.getByTestId('stage').boundingBox())!;
  expect(Math.abs(st.width / st.height - 16 / 9)).toBeLessThan(0.01);
  await page.reload();
  await expect(page.getByTestId('stage')).toBeVisible();
  expect(Math.abs((await page.locator('.ed').evaluate((e) => e.getBoundingClientRect().width)) - 624)).toBeLessThan(3);
});

test('drop a .typ file: opens it as a new talk, asking first over unsaved changes', async ({ page }) => {
  await open(page, { talk: 'example' });
  await cursorTo(page, 15);
  await page.keyboard.type('x');
  const drop = async () => {
    const dt = await page.evaluateHandle(() => {
      const d = new DataTransfer();
      d.items.add(new File(['#scene[\n  #state[Dropped words]\n]'], 'dropped.typ'));
      return d;
    });
    await page.locator('.app').dispatchEvent('dragover', { dataTransfer: dt });
    await page.locator('.app').dispatchEvent('drop', { dataTransfer: dt });
  };
  await drop();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('Unsaved changes in clocks');
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('.mbtn .nm')).toHaveText('clocks');
  await drop();
  await page.getByRole('button', { name: 'Discard and open dropped' }).click();
  await expect(page.locator('.mbtn .nm')).toHaveText('dropped');
  await expect(stageFrame(page).getByText('Dropped words')).toBeVisible();
});

test('Ctrl+S: asks for a folder the first time, then writes the talk there', async ({ page }) => {
  // The folder picker answers with the origin private file system, a folder the test can read back.
  await page.addInitScript(() => {
    (window as any).showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      const d = await root.getDirectoryHandle('talk', { create: true });
      (d as any).queryPermission = async () => 'granted';
      (d as any).requestPermission = async () => 'granted';
      (window as any).picked = ((window as any).picked ?? 0) + 1;
      return d;
    };
  });
  await open(page, { talk: 'example' });
  await cursorTo(page, 15);
  await page.keyboard.type('Saved ');
  // The editor takes typed text through the DOM a moment later; the talk has changes before Ctrl+S.
  await expect.poll(() => page.evaluate(() => (window as any).pp.get().dirty)).toBe(true);
  await page.keyboard.press('Control+S');
  await expect.poll(() => page.evaluate(() => (window as any).pp.get().dirty)).toBe(false);
  // A file being written cannot be read until its writer closes; such a read counts as not there yet.
  const read = () =>
    page.evaluate(async () => {
      try {
        const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('talk');
        return await (await (await d.getFileHandle('clocks.typ')).getFile()).text();
      } catch {
        return '';
      }
    });
  await expect.poll(read).toMatch(/Saved +Every clock lies\./);
  await page.keyboard.type('again ');
  await expect.poll(() => page.evaluate(() => (window as any).pp.get().dirty)).toBe(true);
  await page.keyboard.press('Control+S');
  await expect.poll(read).toMatch(/Saved again +Every clock lies\./);
  expect(await page.evaluate(() => (window as any).picked)).toBe(1);
});

test('browser back: nothing, on purpose (no screen adds a history entry); window resize: the layout follows', async ({ page }) => {
  await open(page, { fixture: '', line: '150' });
  const entries = await page.evaluate(() => history.length);
  await page.keyboard.press('Alt+O');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+K');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => history.length)).toBe(entries);
  const w1 = (await page.getByTestId('stage').boundingBox())!.width;
  await page.setViewportSize({ width: 1100, height: 800 });
  await expect.poll(async () => (await page.getByTestId('stage').boundingBox())!.width).toBeLessThan(w1);
});

test('select text in editor: the selection shows, on the active line and on the lines of the step under the cursor', async ({ page }) => {
  await open(page, { fixture: '', line: '11' });
  await cursorTo(page, 11, 60);
  const line = page.locator('.cm-line', { hasText: 'the four scenes of this chapter' });
  const b = (await line.boundingBox())!;
  // A strip of text left of the cursor, clear of the caret at either end of the selection.
  const clip = { x: b.x + 40, y: b.y + 2, width: 160, height: 14 };
  const before = await page.screenshot({ clip });
  for (let i = 0; i < 40; i++) await page.keyboard.press('Shift+ArrowLeft');
  await page.waitForTimeout(100);
  const after = await page.screenshot({ clip });
  expect(after.equals(before)).toBe(false);
  // The selection is drawn above the line backgrounds, not under them.
  const z = await page.evaluate(() => getComputedStyle(document.querySelector('.cm-selectionLayer')!).zIndex);
  expect(Number(z)).toBeGreaterThan(0);
});

test('phone width: the top bar buttons keep their names with their labels hidden', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // The limit fixture: automatic updates stopped, so the Update button shows beside Present.
  await open(page, { fixture: 'limit' });
  await expect(page.getByRole('button', { name: 'Present' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Update \d+ scenes?/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
