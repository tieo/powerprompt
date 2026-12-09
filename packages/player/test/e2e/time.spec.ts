// The player's clock: a still of (scene, step, t) is the frame the live run showed at t (pixel for pixel), and a
// timed state advances by itself within 50 ms of its duration (R43), with the network cut off.
import { expect, test, type Page } from '@playwright/test';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { cpus, loadavg } from 'node:os';
import { call, events, expectSound, libs, model, pageState, plainResults, smoke, start } from './harness.js';

const loadPerCore = () => (loadavg()[0] / cpus().length).toFixed(2);

async function shot(page: Page) {
  return PNG.sync.read(await page.locator('iframe').screenshot({ animations: 'allow' }));
}

function diff(a: PNG, b: PNG) {
  expect([a.width, a.height]).toEqual([b.width, b.height]);
  return pixelmatch(a.data, b.data, null, a.width, a.height, { threshold: 0 });
}

/** Where two frames differ, for the failure message. */
function where(a: PNG, b: PNG) {
  const out: string[] = [];
  for (let i = 0; i < a.width * a.height && out.length < 8; i++)
    for (let c = 0; c < 4; c++)
      if (a.data[i * 4 + c] !== b.data[i * 4 + c]) {
        out.push(`${i % a.width},${Math.floor(i / a.width)}: ${a.data.slice(i * 4, i * 4 + 4).join('/')} vs ${b.data.slice(i * 4, i * 4 + 4).join('/')}`);
        break;
      }
  return out;
}

// Live: step forward by key with the clock running, wait real time, pause. Still: a fresh player asked for that
// step at the paused t.
const LIVE: [string, number, number][] = [
  ['c--claude-sonnet-5-5--sci-entropie', 1, 650],
  ['c-tools-all--claude-opus-5-5--prod-pi', 2, 900],
  ['c-tools-all--claude-opus-5-5--sci-entropie', 1, 400],
  ['c-tools-all--claude-haiku-5-5--eng-kabel', 1, 1200],
  ['c-tools-all--claude-sonnet-5-5--fin-zins-code', 1, 120],
];

const DIFFS: Record<string, number> = {};
const PIXEL_SLACK = 100;
test.afterAll(() => console.log('still vs live differing pixels:', JSON.stringify(DIFFS)));

for (const [name, step, wait] of LIVE)
  test(`still equals live at the same t: ${name} step ${step}`, async ({ page }) => {
    const f = smoke(name);
    const opts = { doc: f.doc, results: { [f.doc.scenes[0].id]: f.result }, libs };
    await start(page, opts);
    for (let k = 0; k < step; k++) await call(page, 'next');
    await page.waitForTimeout(wait);
    const live = await call<any>(page, 'pause');
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const a = await shot(page);
    const liveState = await pageState(page);
    await start(page, { ...opts, playing: false });
    const still = await call<any>(page, 'still', 0, step, live.t);
    expect(still.t).toBe(live.t);
    const b = await shot(page);
    const stillState = await pageState(page);
    const d = diff(a, b);
    DIFFS[`${name}@${step}:${Math.round(live.t)}`] = d;
    // What the player sets is the same to the last digit; Chromium may still draw a few edge pixels differently for
    // the same page state (raster.spec.ts), so pixels get a bound, the page state none.
    expect(stillState).toBe(liveState);
    expect(d, where(a, b).join('; ')).toBeLessThanOrEqual(PIXEL_SLACK);
  });

test('a still is the same frame however often it is taken, and seeking back replays it', async ({ page }) => {
  const f = smoke('c-tools-all--claude-opus-5-5--prod-pi');
  await start(page, { doc: f.doc, results: { [f.doc.scenes[0].id]: f.result }, libs, playing: false });
  await call(page, 'still', 0, 2, 777);
  const a = await shot(page);
  await call(page, 'still', 0, 3, 100);
  await call(page, 'still', 0, 2, 777);
  const b = await shot(page);
  await call(page, 'seek', 2000);
  await call(page, 'seek', 777);
  const c = await shot(page);
  expect(diff(a, b)).toBe(0);
  expect(diff(a, c)).toBe(0);
  await expectSound(page);
});

test('timed states advance by themselves within 50 ms of their duration @timing', async ({ page }) => {
  // `#state(after: "300ms")`, `"450ms"`, `"200ms"`, then an untimed state, as the parser reads them.
  const doc = model('sources-timed');
  await start(page, { doc, results: plainResults(doc) });
  await page.waitForFunction(() => (window as any).events.filter((e: any) => e.data?.cause === 'timer').length >= 3, null, { timeout: 5000 });
  const all = await events(page, 'state');
  const timer = all.filter((e) => e.data.cause === 'timer');
  expect(timer.map((e) => e.data.step)).toEqual([1, 2, 3]);
  const applied = timer.map((e) => e.data.appliedMs);
  const painted = timer.map((e) => e.data.latencyMs);
  console.log('timed advance lateness (ms), applied:', applied.map((x: number) => Math.round(x)), 'painted:', painted.map((x: number) => Math.round(x)), 'load per core:', loadPerCore());
  for (const l of applied) expect(l).toBeLessThan(50);
  // Measured on the host's clock as well: the gaps between the events match the durations.
  const at = [all.find((e) => e.data.cause === 'load')!.at, ...timer.map((e) => e.at)];
  const gaps = at.slice(1).map((x, i) => x - at[i]);
  console.log('timed advance gaps on the host (ms):', gaps.map((x) => Math.round(x)));
  [300, 450, 200].forEach((d, i) => expect(Math.abs(gaps[i] - d)).toBeLessThan(50));
  // The last state has no duration: it stays.
  await page.waitForTimeout(600);
  expect((await events(page, 'state')).filter((e) => e.data.cause === 'timer').length).toBe(3);
  await expectSound(page);
});
