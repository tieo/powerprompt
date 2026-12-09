// R26: next advances one state within 100 ms, by key, click and API; R30: one step per #state, no model involved
// (every request leaving the page is refused by the harness).
import { expect, test, type Page } from '@playwright/test';
import { cpus, loadavg } from 'node:os';
import { call, events, expectSound, frameOf, libs, model, plainResults, smoke, start } from './harness.js';

function p95(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))];
}

async function stepAll(page: Page, how: 'key' | 'click' | 'api', n: number) {
  const hostMs: number[] = [];
  for (let i = 0; i < n; i++) {
    const before = (await events(page, 'state')).length;
    const t0 = await page.evaluate(() => performance.now());
    if (how === 'key') await page.keyboard.press(i % 2 ? 'ArrowRight' : 'Space');
    else if (how === 'click') await page.locator('iframe').click({ position: { x: 640, y: 360 } });
    else await call(page, 'next');
    await page
      .waitForFunction((b) => (window as any).events.filter((e: any) => e.type === 'state').length > b, before, { timeout: 5000 })
      .catch(async (e) => {
        throw new Error(`no step after ${how} ${i}: ${JSON.stringify((await events(page)).slice(-4).map((x) => x.data))}; ${e}`);
      });
    const ev = (await events(page, 'state')).at(-1)!;
    hostMs.push(ev.at - t0);
  }
  return hostMs;
}

const MEASURED: Record<string, unknown> = {};
test.afterAll(() => console.log('stepping latencies (ms):', JSON.stringify(MEASURED), 'load per core:', (loadavg()[0] / cpus().length).toFixed(2)));

test('steps by key, click and API within 100 ms through a talk @timing', async ({ page }) => {
  const doc = model('talks-clocks');
  await start(page, { doc, results: plainResults(doc), transition: 'auto' });
  const total = doc.scenes.reduce((s, x) => s + Math.max(1, x.states), 0);
  await page.locator('iframe').focus();
  await frameOf(page).locator('body').focus();
  const hostKey = await stepAll(page, 'key', Math.min(12, total - 1));
  const keyEvents = (await events(page, 'state')).filter((e) => e.data.cause === 'key').map((e) => e.data.latencyMs);
  await call(page, 'first');
  const hostClick = await stepAll(page, 'click', 8);
  const clickEvents = (await events(page, 'state')).filter((e) => e.data.cause === 'click').map((e) => e.data.latencyMs);
  await call(page, 'first');
  const hostApi = await stepAll(page, 'api', 8);
  const detail = (await events(page, 'state')).filter((e) => e.data.cause !== 'load' && e.data.cause !== 'api').map((e) => `${e.data.cause}:${e.data.scene}/${e.data.step}:${Math.round(e.data.latencyMs)}=${Math.round(e.data.appliedMs ?? -1)}+paint (settle ${Math.round(e.data.settleMs ?? -1)}, work ${Math.round(e.data.workMs ?? -1)})`);
  MEASURED.talkSteps = detail;
  MEASURED.talk = { keyFrame: p95(keyEvents), keyHost: p95(hostKey), clickFrame: p95(clickEvents), clickHost: p95(hostClick), apiHost: p95(hostApi) };
  expect(keyEvents.length).toBeGreaterThan(5);
  expect(p95(keyEvents)).toBeLessThan(100);
  expect(p95(clickEvents)).toBeLessThan(100);
  expect(p95(hostKey)).toBeLessThan(100);
  expect(p95(hostApi)).toBeLessThan(100);
  await expectSound(page);
});

test('steps within 100 ms through a heavy generated scene, and back @timing', async ({ page }) => {
  const f = smoke('c-tools-all--claude-opus-5-5--prod-pi');
  await start(page, { doc: f.doc, results: { [f.doc.scenes[0].id]: f.result }, libs });
  await frameOf(page).locator('body').focus();
  const next: number[] = [];
  const back: number[] = [];
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowLeft']) {
    const before = (await events(page, 'state')).length;
    await page.keyboard.press(key);
    await page.waitForFunction((b) => (window as any).events.filter((e: any) => e.type === 'state').length > b, before, { timeout: 5000 });
    const e = (await events(page, 'state')).at(-1)!.data;
    (key === 'ArrowRight' ? next : back).push(e.latencyMs);
    await page.waitForTimeout(150);
  }
  MEASURED.heavy = { next: next.map(Math.round), back: back.map(Math.round) };
  // R26 bounds next; previous replays the scene from its start, which this scene's code makes slower.
  expect(Math.max(...next)).toBeLessThan(100);
  expect(Math.max(...back)).toBeLessThan(300);
  await expectSound(page);
});

test('stays put past the last step and before the first', async ({ page }) => {
  const doc = model('sources-steps');
  await start(page, { doc, results: plainResults(doc) });
  let p = await call<any>(page, 'prev');
  expect([p.sceneIndex, p.step]).toEqual([0, 0]);
  p = await call<any>(page, 'last');
  expect([p.sceneIndex, p.step]).toEqual([2, 3]);
  p = await call<any>(page, 'next');
  expect([p.sceneIndex, p.step]).toEqual([2, 3]);
  // One step per #state: scene a 3, b 1, c 4.
  await call(page, 'first');
  const seen: string[] = [];
  for (let i = 0; i < 10; i++) {
    const q = await call<any>(page, 'next');
    seen.push(`${q.scene}:${q.step}`);
  }
  expect(seen).toEqual(['a:1', 'a:2', 'b:0', 'c:0', 'c:1', 'c:2', 'c:3', 'c:3', 'c:3', 'c:3']);
});
