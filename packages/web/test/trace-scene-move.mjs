// Where a scene change on the stage spends its time: timestamps from inside the player's frame (the command
// arriving, the view transition's call, update, ready and end) beside every frame the browser painted (a CDP
// screencast), each scored by how far the stage is from the old and from the new frame. Element screenshots are
// no film: one takes longer than the whole move while the page builds its thumbnails.
//   node test/browser.mjs run test/trace-scene-move.mjs
import { createRequire } from 'node:module';
import { loadavg, cpus } from 'node:os';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('@playwright/test');
const s = await serve();
// The full Chromium on the host's GPU, as browsers draw (see test/e2e/scene-move.spec.ts).
const b = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=gl-egl'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
console.log(`load ${loadavg().map((x) => x.toFixed(2)).join(' ')} on ${cpus().length} threads`);

await p.addInitScript(() => {
  const origin = performance.timeOrigin;
  const rnow = performance.now.bind(performance);
  const at = () => origin + rnow();
  const log = (window.__ppLog = []);
  const L = (k, x = '') => log.push([at(), k, x]);
  window.__ppAt = at;
  window.__ppRaf = window.requestAnimationFrame.bind(window);
  if (window === window.top) {
    window.addEventListener('message', (e) => {
      const d = e.data;
      if (d && d.event === 'state') L('state', `${d.data.cause} settle ${Math.round(d.data.settleMs ?? -1)} ms, work ${Math.round(d.data.workMs ?? -1)} ms`);
    });
    new PerformanceObserver((l) => l.getEntries().forEach((e) => log.push([origin + e.startTime, 'longtask', `${Math.round(e.duration)} ms`]))).observe({ type: 'longtask', buffered: false });
    new PerformanceObserver((l) => l.getEntries().forEach((e) => log.push([origin + e.startTime, 'loaf', `${Math.round(e.duration)} ms render ${Math.round(e.renderStart ? e.startTime + e.duration - e.renderStart : 0)}ms ${e.scripts.slice(0, 3).map((x) => `${x.invoker} ${Math.round(x.duration)}ms fwd ${Math.round(x.forcedStyleAndLayoutDuration)}ms ${(x.sourceFunctionName || '')} ${(x.sourceURL || '').slice(-30)}`).join(' | ')}`]))).observe({ type: 'long-animation-frame', buffered: false });
    return;
  }
  new PerformanceObserver((l) => l.getEntries().forEach((e) => log.push([origin + e.startTime, 'frame loaf', `${Math.round(e.duration)} ms ${e.scripts.slice(0, 3).map((x) => `${x.invoker} ${Math.round(x.duration)}ms ${x.sourceFunctionName || ''}`).join(' | ')}`]))).observe({ type: 'long-animation-frame', buffered: false });
  window.addEventListener('message', (e) => {
    const d = e.data;
    if (d && d.cmd && d.cmd !== 'cmd') log.push([at(), 'frame msg', d.cmd]);
    if (d && d.cmd) L('cmd', `${d.cmd}${d.scene != null ? ` ${d.scene}/${d.step}` : ''}`);
  }, true);
  const svt = Document.prototype.startViewTransition;
  if (svt)
    Document.prototype.startViewTransition = function (cb) {
      L('vt:start');
      const tr = svt.call(this, () => {
        L('vt:update');
        const r = cb();
        L('vt:updated');
        return r;
      });
      tr.ready.then(() => L('vt:ready', [...new Set(document.getAnimations().map((a) => a.effect?.pseudoElement?.replace(/^::view-transition-[a-z-]+\(|\)$/g, '')).filter(Boolean))].join(' ')), (e) => L('vt:ready-failed', String(e)));
      tr.finished.then(() => L('vt:finished'));
      return tr;
    };
  const raf = window.requestAnimationFrame.bind(window);
  const tick = () => {
    const as = document.getAnimations().filter((a) => a.effect?.pseudoElement?.startsWith('::view-transition-old(root'));
    if (as.length && log.filter((x) => x[1] === 'vt:frame').length < 6) L('vt:frame', as.map((a) => `${a.playState} t=${Math.round(a.currentTime)} start=${Math.round(a.startTime ?? -1)} now=${Math.round(document.timeline.currentTime)}`).join(', '));
    raf(tick);
  };
  raf(tick);
});

const cdp = await p.context().newCDPSession(p);
let frames = [];
cdp.on('Page.screencastFrame', (f) => {
  frames.push({ at: f.metadata.timestamp * 1000, data: f.data });
  cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
});

// Scores each painted frame inside `clip` by its mean pixel distance to the first and the last frame, in a page of
// its own so decoding stays out of the measured one.
const judge = await b.newPage();
async function score(list, clip) {
  return judge.evaluate(async ({ list, clip }) => {
    const px = async (d) => {
      const img = new Image();
      img.src = 'data:image/jpeg;base64,' + d;
      await img.decode();
      const k = img.naturalWidth / innerWidthOf;
      const c = new OffscreenCanvas(160, 90);
      const g = c.getContext('2d');
      g.drawImage(img, clip.x * k, clip.y * k, clip.width * k, clip.height * k, 0, 0, 160, 90);
      return g.getImageData(0, 0, 160, 90).data;
    };
    var innerWidthOf = 1440;
    const all = [];
    for (const f of list) all.push(await px(f.data));
    const dist = (a, c) => {
      let n = 0;
      for (let i = 0; i < a.length; i += 4) n += Math.abs(a[i] - c[i]) + Math.abs(a[i + 1] - c[i + 1]) + Math.abs(a[i + 2] - c[i + 2]);
      return n / (a.length / 4) / 3;
    };
    return all.map((x) => ({ old: dist(x, all[0]), new: dist(x, all.at(-1)) }));
  }, { list, clip });
}

const frameOf = () => p.frames().find((f) => f !== p.mainFrame());

async function film(label, stage, act) {
  const f = frameOf();
  await p.evaluate(() => {
    if (window.__ppSub) return;
    window.__ppSub = true;
    let last = window.pp.get().spot;
    window.pp.subscribe(() => {
      const s = window.pp.get().spot;
      if (s !== last) window.__ppLog.push([window.__ppAt(), 'store spot', JSON.stringify(s)]);
      last = s;
    });
  });
  for (const o of p.frames()) await o.evaluate(() => window.__ppLog && (window.__ppLog.length = 0)).catch(() => {});
  await p.evaluate(() => (window.__ppLog.length = 0));
  frames = [];
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 70, everyNthFrame: 1 });
  await p.waitForTimeout(300);
  const t0 = await p.evaluate(() => window.__ppAt());
  await act();
  await p.waitForTimeout(2000);
  await cdp.send('Page.stopScreencast');
  const clip = await stage.boundingBox();
  const before = frames.filter((x) => x.at < t0).at(-1);
  const after = frames.filter((x) => x.at >= t0);
  const list = [before ?? after[0], ...after];
  const sc = await score(list, clip);
  console.log(`\n== ${label}`);
  console.log('painted frames, ms after input: distance to the old frame / to the new one (0..255)');
  console.log(list.slice(1).map((x, i) => `${Math.round(x.at - t0)}:${sc[i + 1].old.toFixed(1)}/${sc[i + 1].new.toFixed(1)}`).join('  '));
  const others = [];
  for (const o of p.frames()) if (o !== p.mainFrame() && o !== f) others.push(...(await o.evaluate(() => window.__ppLog.filter((x) => x[1] === 'frame loaf' || x[1] === 'frame msg')).catch(() => [])).map((x) => [x[0], `other ${x[1]}`, x[2]]));
  const marks = await p.evaluate(() => performance.getEntriesByType('mark').filter((m) => m.name.startsWith('pp-')).map((m) => [performance.timeOrigin + m.startTime, 'mark', m.name]));
  const log = [...marks, ...others, ...(await f.evaluate(() => window.__ppLog)), ...(await p.evaluate(() => window.__ppLog)).map((e) => [e[0], `page ${e[1]}`, e[2]])].sort((a, c) => a[0] - c[0]);
  for (const [at, k, x] of log) console.log(`${String(Math.round(at - t0)).padStart(6)} ms  ${k}  ${x}`);
}

const to = async (needle) => {
  const at = await p.evaluate((n) => window.pp.get().source.indexOf(n), needle);
  if (at < 0) throw new Error(`no ${needle}`);
  await p.evaluate((a) => window.pp.editor.moveCursor(a), at);
};
const spot = () => p.evaluate(() => JSON.stringify(window.pp.get().spot));

await p.goto(s.url + '?fixture=&line=1');
await p.waitForSelector('[data-testid=stage][data-ready]', { timeout: 20000 });
const stage = p.getByTestId('stage');
// Does the frame share the page's main thread? Its own frames while the page is busy for 300 ms.
{
  const f = frameOf();
  await f.evaluate(() => {
    const raf = window.__ppRaf;
    window.__gaps = [];
    let last = window.__ppAt();
    const tick = () => { const n = window.__ppAt(); window.__gaps.push(Math.round(n - last)); last = n; if (window.__gaps.length < 60) raf(tick); };
    raf(tick);
  });
  await p.evaluate(() => { const e = performance.now() + 300; while (performance.now() < e); });
  await p.waitForTimeout(800);
  const gaps = await f.evaluate(() => window.__gaps);
  console.log('frame rAF gaps while the page is busy 300 ms: max', Math.max(...gaps), 'ms; all', gaps.join(' '));
}
await to('[−2,147,483,648]');
await p.waitForTimeout(3000);
console.log('from', await spot());
const leapLine = await p.locator('.cm-line', { hasText: '27 leap seconds' }).boundingBox();
await film('cursor: y2038 last step -> leap step 2 (shares <counter>), a click on the source line', stage, () => p.mouse.click(leapLine.x + 40, leapLine.y + leapLine.height / 2));
console.log('to', await spot());
await to('[−2,147,483,648]');
await p.waitForTimeout(3000);
console.log('from', await spot());
const bx = await stage.boundingBox();
await film('click on the stage at the last step of y2038', stage, () => p.mouse.click(bx.x + bx.width / 2, bx.y + bx.height / 2));
console.log('to', await spot());

await p.goto(s.url + '?fixture=&line=1&screen=present');
await p.waitForSelector('[data-testid=present] iframe', { timeout: 20000 });
await to('[−2,147,483,648]');
await p.waitForTimeout(3000);
console.log('from', await spot());
await film('present: ArrowRight at the last step of y2038', p.locator('[data-testid=present] .cur .stg'), () => p.keyboard.press('ArrowRight'));
console.log('to', await spot());
await b.close();
await s.stop();
