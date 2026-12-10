// Error reporting (spec/ui.yaml, reporting and report-problem): every fault and every wrong layout reaches the DSN in
// report.json once, with the state and the numbers; without report.json nothing is sent and nothing breaks. The DSN
// host is intercepted, so each envelope the SDK posts is read back here.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { cursorTo, open } from './helpers';

const DSN = 'http://publickey@reports.test/7';

interface Envelope {
  header: Record<string, any>;
  items: { header: Record<string, any>; payload: any }[];
}

function parse(body: string): Envelope {
  const lines = body.split('\n');
  const header = JSON.parse(lines[0]);
  const items: Envelope['items'] = [];
  for (let i = 1; i + 1 < lines.length; i += 2) {
    if (!lines[i]) break;
    const h = JSON.parse(lines[i]);
    let p: any = lines[i + 1];
    try {
      p = JSON.parse(p);
    } catch {
      // An attachment's raw bytes.
    }
    items.push({ header: h, payload: p });
  }
  return { header, items };
}

/** Serves report.json with the test DSN and collects what the SDK sends to it. */
async function reporting(page: Page, opts: { dsn?: boolean; status?: number } = {}) {
  const sent: Envelope[] = [];
  const others: string[] = [];
  await page.route('**/report.json', (r) => (opts.dsn === false ? r.fulfill({ status: 404 }) : r.fulfill({ json: { dsn: DSN } })));
  await page.route('http://reports.test/**', async (r) => {
    const body = r.request().postData() ?? '';
    try {
      sent.push(parse(body));
    } catch (e) {
      // An envelope this test cannot read fails the test that waits for it, with the body to look at.
      sent.push({ header: { unreadable: String(e), body: body.slice(0, 2000) }, items: [] });
    }
    await r.fulfill({ status: opts.status ?? 200, headers: { 'access-control-allow-origin': '*' }, json: { id: 'x' } });
  });
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.hostname !== '127.0.0.1' && !u.protocol.startsWith('data') && u.hostname !== 'reports.test') others.push(r.url());
  });
  const events = () => sent.flatMap((e) => e.items.filter((i) => i.header.type === 'event').map((i) => i.payload));
  return { sent, events, others };
}

const layoutEvents = (events: any[], check: string) => events.filter((e) => e.tags?.check === check);
/** A resize starts the checks at once (300 ms later), then the second look confirms 1 s on. */
async function nudge(page: Page) {
  const v = page.viewportSize()!;
  await page.setViewportSize({ width: v.width - 1, height: v.height });
  await page.setViewportSize(v);
}
const state = (e: any) => e.contexts.state.state.value;

function expectTags(e: any) {
  expect(e.tags.build).toBeTruthy();
  expect(e.tags.viewport).toMatch(/^\d+x\d+$/);
  expect(Number(e.tags.dpr)).toBeGreaterThan(0);
  expect(Number(e.tags.zoom)).toBeGreaterThan(0);
  expect(e.tags.browser).toMatch(/^Chrome \d+/);
  expect(e.tags.screen).toBe('workspace');
}

test('no report.json: nothing is sent, nothing thrown, the console says so once', async ({ page }) => {
  const r = await reporting(page, { dsn: false });
  const info: string[] = [];
  page.on('console', (m) => m.text().includes('error reporting is off') && info.push(m.text()));
  const errors = await open(page);
  await page.evaluate(() => console.error('a console error with reporting off'));
  await nudge(page);
  await page.waitForTimeout(2000);
  expect(r.sent).toEqual([]);
  expect(r.others).toEqual([]);
  expect(errors).toEqual([]);
  expect(info).toHaveLength(1);
  // Report a problem is there, off.
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('menuitem', { name: /Report a problem/ })).toHaveAttribute('aria-disabled', 'true');
});

test('a normal session sends nothing, at narrow, usual and wide windows', async ({ page }) => {
  const r = await reporting(page);
  const errors = await open(page);
  for (const line of [12, 80, 155]) {
    await cursorTo(page, line);
    await page.waitForTimeout(300);
  }
  for (const size of [{ width: 390, height: 800 }, { width: 1100, height: 760 }, { width: 1680, height: 1000 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(1600);
  }
  // The 5 s idle round, and its second look.
  await page.waitForTimeout(6500);
  expect(r.events().map((e) => `${e.tags?.check ?? e.tags?.kind}: ${e.message ?? e.exception?.values?.[0]?.value} ${JSON.stringify(e.contexts?.measured ?? {})}`)).toEqual([]);
  expect(errors).toEqual([]);
});

test('an uncaught error, a rejection and a console.error each reach the DSN with state and steps', async ({ page }) => {
  const r = await reporting(page);
  await open(page);
  await cursorTo(page, 155);
  await page.waitForTimeout(300);
  const seen: string[] = [];
  page.on('console', (m) => seen.push(`${m.type()} ${m.text().slice(0, 120)}`));
  page.on('pageerror', (e) => seen.push(`pageerror ${e.message}`));
  // A script of the page's own (an evaluated one counts as another origin, whose errors the browser hides).
  await page.addScriptTag({
    content: `setTimeout(() => { throw new Error('thrown on purpose'); });
      void Promise.reject(new Error('rejected on purpose'));
      console.error('folder sync', new Error('logged on purpose'));`,
  });
  const byValue = (v: string) => r.events().find((e) => e.exception?.values?.some((x: any) => x.value?.includes(v)));
  await expect
    .poll(() => ['thrown on purpose', 'rejected on purpose', 'logged on purpose'].filter((v) => !byValue(v)), { timeout: 10_000 })
    .toEqual([])
    .catch(async (err) => {
      const rep = await page.evaluate(() => ({ status: (window as any).ppReport?.status, log: (window as any).ppReport?.log }));
      console.log('DIAG', JSON.stringify({ rep, sent: r.sent.map((x) => x.items.map((i) => [i.header.type, i.payload?.exception?.values?.[0]?.value])), seen }));
      throw err;
    });
  for (const v of ['thrown on purpose', 'rejected on purpose', 'logged on purpose']) {
    const e = byValue(v);
    expect(e, v).toBeTruthy();
    expectTags(e);
    const s = state(e);
    expect(s.state.source.length).toBeGreaterThan(1000);
    expect(s.state.settings.apiKey).toBe('');
    expect(s.boxes.pane.w).toBeGreaterThan(0);
    expect(s.editor.lines.length).toBeGreaterThan(5);
    // The app's own steps: the cursor move to line 155 moved the stage.
    expect(e.breadcrumbs.some((b: any) => b.category?.startsWith('stage.'))).toBe(true);
    expect(e.breadcrumbs.length).toBeLessThanOrEqual(100);
  }
  expect(byValue('thrown on purpose').tags.mechanism).toBe('onerror');
  expect(byValue('rejected on purpose').tags.mechanism).toBe('unhandledrejection');
  expect(byValue('logged on purpose').tags.kind).toBe('console');
  // Errors keep their own type; a console.error without an Error is named.
  expect(byValue('thrown on purpose').exception.values[0].type).toBe('Error');
});

test('a burst of errors at once all reach the DSN', async ({ page }) => {
  const r = await reporting(page);
  await open(page);
  // Each event carries the whole state (tens of KB); posted together they pass the browser's 64 KB keepalive budget.
  await page.addScriptTag({ content: `for (let i = 0; i < 8; i++) setTimeout(() => { throw new Error('burst ' + i); });` });
  const got = () => r.events().filter((e) => /^burst \d$/.test(e.exception?.values?.[0]?.value ?? '')).length;
  await expect.poll(got, { timeout: 10_000 }).toBe(8);
});

test('scene code that throws is reported once, with the scene and phase', async ({ page }) => {
  const r = await reporting(page);
  await open(page);
  await page.evaluate(() => {
    const pp = (window as any).pp;
    const s = pp.get();
    const scene = s.spot.scene;
    pp.load(
      {
        name: s.name,
        source: s.source,
        versions: { [scene]: [{ result: { html: '<p>x</p>', js: 'throw new Error("scene fault on purpose")' }, model: 'm', way: 'redesign', costUsd: null, ms: 1, at: new Date().toISOString() }] },
        runs: [],
      },
      null,
    );
  });
  await expect.poll(() => r.events().filter((e) => e.tags?.kind === 'player').length, { timeout: 10_000 }).toBeGreaterThanOrEqual(1);
  await page.waitForTimeout(1500);
  const faults = r.events().filter((e) => e.tags?.kind === 'player');
  expect(faults).toHaveLength(1);
  expect(faults[0].exception.values[0].type).toBe('SceneFault');
  expect(faults[0].exception.values[0].value).toContain('scene fault on purpose');
  expect(faults[0].tags.scene).toBeTruthy();
  expect(faults[0].contexts.measured.fault.phase).toBeTruthy();
});

test('an editor line far taller than its text is reported once, with its numbers', async ({ page }) => {
  const r = await reporting(page);
  await open(page);
  await page.addStyleTag({ content: '.cm-activeLine { padding-bottom: 400px !important; }' });
  await nudge(page);
  await expect.poll(() => layoutEvents(r.events(), 'editor-line-tall').length, { timeout: 8000 }).toBe(1);
  const e = layoutEvents(r.events(), 'editor-line-tall')[0];
  expectTags(e);
  // GlitchTip titles the issue "<type>: <value>": the type is set by name, never the minified bundle's.
  expect(e.exception.values[0].type).toBe('LayoutCheck editor-line-tall');
  expect(e.exception.values[0].value).toMatch(/^editor line \d+ px tall for \d+ characters$/);
  // The steps start at page load.
  expect(e.breadcrumbs[0].category).toBe('load');
  expect(e.breadcrumbs.some((b: any) => b.category === 'layout' && b.message === 'resize')).toBe(true);
  const m = e.contexts.measured;
  expect(m.height).toBeGreaterThan(6 * m.lineHeight);
  expect(m.length).toBeLessThan(200);
  expect(m.computed.paddingLeft).toMatch(/px$/);
  expect(m.computed.textIndent).toMatch(/px$/);
  expect(m.style).toContain('text-indent');
  expect(m.line).toBeGreaterThan(0);
  expect(m.boxes.pane.w).toBeGreaterThan(0);
  expect(m.editorWidth).toBeGreaterThan(0);
  expect('settingsEditorWidth' in m).toBe(true);
  expect(m.scene).toBeTruthy();
  // Once per page load.
  await nudge(page);
  await page.waitForTimeout(2000);
  expect(layoutEvents(r.events(), 'editor-line-tall')).toHaveLength(1);
});

test('an editor showing no text where the source has some is reported', async ({ page }) => {
  const r = await reporting(page);
  await open(page);
  await page.addStyleTag({ content: '.cm-content .cm-line { text-indent: -20000px !important; padding-left: 0 !important; }' });
  await nudge(page);
  await expect.poll(() => layoutEvents(r.events(), 'editor-blank').length, { timeout: 8000 }).toBe(1);
  const m = layoutEvents(r.events(), 'editor-blank')[0].contexts.measured;
  expect(m.linesInView).toBeGreaterThan(5);
  expect(m.withText).toBeGreaterThan(0);
});

test('undrawn editor lines inside the visible box are reported', async ({ page }) => {
  const r = await reporting(page);
  await open(page);
  // A gap as CodeMirror draws one for lines outside its viewport, here inside the visible box.
  await page.evaluate(() => {
    const c = document.querySelector('.cm-content')!;
    const g = document.createElement('div');
    g.className = 'cm-gap';
    g.style.cssText = 'position:absolute;top:0;left:0;right:0;height:400px';
    document.querySelector('.cm-scroller')!.appendChild(g);
    void c;
  });
  await nudge(page);
  await expect.poll(() => layoutEvents(r.events(), 'editor-gap').length, { timeout: 8000 }).toBe(1);
  expect(layoutEvents(r.events(), 'editor-gap')[0].contexts.measured.inView).toBeGreaterThan(20);
});

test('a stage wider than its pane is reported with both boxes', async ({ page }) => {
  const r = await reporting(page);
  await open(page);
  await page.addStyleTag({ content: '[data-testid=stage] { min-width: 3000px !important; }' });
  await nudge(page);
  const stage = () => r.events().filter((e) => e.tags?.check === 'overflow' && e.contexts.measured.part === 'stage');
  await expect.poll(() => stage().length, { timeout: 8000 }).toBe(1);
  const e = stage()[0];
  const m = e.contexts.measured;
  expect(m.part).toBe('stage');
  expect(m.beyond.right).toBeGreaterThan(100);
  expect(m.boxes.stage.w).toBeGreaterThan(m.boxes.pane.w);
  expect(m.layout.stage).toBeGreaterThan(0);
});

test('the page scrolling sideways is reported', async ({ page }) => {
  const r = await reporting(page);
  await open(page);
  await page.evaluate(() => {
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;left:0;top:0;width:5000px;height:1px';
    document.body.appendChild(d);
  });
  await nudge(page);
  await expect.poll(() => r.events().filter((e) => e.contexts?.measured?.part === 'page').length, { timeout: 8000 }).toBe(1);
});

test('a missing step strip and scene row are reported where the layout model has room for them', async ({ page }) => {
  const r = await reporting(page);
  await open(page, { fixture: '', line: '155' });
  await expect(page.getByTestId('steps')).toBeVisible();
  await expect(page.getByTestId('neighbours')).toBeVisible();
  // The strip and the row follow the spot with a delay; they count as missing once it has stood still 2 s.
  await page.waitForTimeout(2000);
  await page.evaluate(() => {
    document.querySelector('.strip')!.remove();
    document.querySelector('.rail')!.remove();
  });
  await nudge(page);
  await expect.poll(() => layoutEvents(r.events(), 'missing-strip').length + layoutEvents(r.events(), 'missing-rail').length, { timeout: 8000 }).toBe(2);
  const strip = layoutEvents(r.events(), 'missing-strip')[0].contexts.measured;
  expect(strip.layout.thumb).toBeGreaterThan(0);
  expect(strip.states).toBeGreaterThanOrEqual(2);
  expect(layoutEvents(r.events(), 'missing-rail')[0].contexts.measured.layout.tiles).toBeGreaterThan(0);
});

test('a box growing round after round is reported', async ({ page }) => {
  const r = await reporting(page);
  await open(page);
  // Wait for the checks to watch the boxes (the load round), then grow the top bar one pixel a frame.
  await page.waitForTimeout(1500);
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        const top = document.querySelector<HTMLElement>('.top')!;
        let h = top.getBoundingClientRect().height;
        let n = 0;
        const grow = () => {
          top.style.height = `${++h}px`;
          if (++n < 30) requestAnimationFrame(grow);
          else done();
        };
        requestAnimationFrame(grow);
      }),
  );
  await expect.poll(() => layoutEvents(r.events(), 'growing').length, { timeout: 5000 }).toBe(1);
  const m = layoutEvents(r.events(), 'growing')[0].contexts.measured;
  expect(m.part).toBe('.top');
  expect(m.sizes.length).toBeGreaterThanOrEqual(8);
});

test('Report a problem sends the state, the steps and the stage picture, shows the id, and takes a note', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const r = await reporting(page);
  await open(page);
  await cursorTo(page, 155);
  // Past the steps' and scenes' delay after a move (800 ms), so the replay, which waits for the page to settle,
  // compares the same screen.
  await page.waitForTimeout(1500);
  await page.locator('.cm-content').press('Control+Alt+p');
  const dialog = page.getByTestId('report');
  await expect(dialog.getByText(/^Sent ·/)).toBeVisible({ timeout: 10_000 });
  const shown = await dialog.getByTestId('report-id').textContent();
  const e = r.events().find((x) => x.tags?.kind === 'manual');
  expect(e).toBeTruthy();
  expect(e.event_id.slice(0, 8)).toBe(shown);
  expect(e.tags.report).toBe(shown);
  expect(e.exception.values[0].type).toBe('ProblemReport');
  expectTags(e);
  const s = state(e);
  expect(s.state.spot.scene).toBeTruthy();
  expect(s.state.source.length).toBeGreaterThan(1000);
  expect(e.breadcrumbs.some((b: any) => b.category === 'report')).toBe(true);
  expect(e.breadcrumbs.some((b: any) => b.category?.startsWith('stage.'))).toBe(true);
  expect(e.contexts.measured.picture.jpeg).toMatch(/^data:image\/jpeg;base64,/);
  expect(e.contexts.measured.boxes.stage.w).toBeGreaterThan(0);
  // The whole id on the clipboard.
  await dialog.getByRole('button', { name: 'Copy the report id' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(e.event_id);
  // The note goes as feedback on that event.
  await dialog.getByRole('textbox', { name: 'Note' }).fill('the editor went blank');
  await dialog.getByRole('textbox', { name: 'Note' }).press('Enter');
  await expect(dialog.getByText('the editor went blank')).toBeVisible();
  const fb = r.sent.flatMap((x) => x.items).find((i) => i.header.type === 'feedback');
  expect(fb?.payload.contexts.feedback.message).toBe('the editor went blank');
  expect(fb?.payload.contexts.feedback.associated_event_id).toBe(e.event_id);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  // The event is enough to see the screen again: test/replay.mjs opens the client in its state.
  const dir = mkdtempSync(join(tmpdir(), 'pp-replay-'));
  const file = join(dir, 'event.json');
  writeFileSync(file, JSON.stringify(e));
  const run = spawnSync(process.execPath, [join(__dirname, '../replay.mjs'), file], { encoding: 'utf8', env: process.env, timeout: 60_000 });
  expect(run.status, run.stderr).toBe(0);
  const out = JSON.parse(run.stdout.trim().split('\n').pop()!);
  expect(existsSync(out.screenshot)).toBe(true);
  expect(out.spot.replayed).toEqual(out.spot.reported);
  expect(out.source.replayed).toBe(out.source.reported);
  expect(out.window).toMatchObject({ w: 1440, h: 900, dpr: 1 });
  expect(out.errors).toEqual([]);
  expect(Object.keys(out.differ)).toEqual([]);
});

test('a report the server refuses shows the failure and sends again on Try again', async ({ page }) => {
  const r = await reporting(page, { status: 500 });
  await open(page);
  await page.locator('.cm-content').press('Control+Alt+p');
  const dialog = page.getByTestId('report');
  await expect(dialog.getByText('the server answered 500')).toBeVisible({ timeout: 10_000 });
  const before = r.events().filter((e) => e.tags?.kind === 'manual').length;
  await dialog.getByRole('button', { name: 'Try again' }).click();
  await expect.poll(() => r.events().filter((e) => e.tags?.kind === 'manual').length).toBe(before + 1);
});
