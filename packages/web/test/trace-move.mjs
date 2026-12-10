// Where the time goes between a cursor move in the editor and the stage standing on the new step: a Chromium trace
// of every process while the cursor moves from truetime step 1 to step 2, summarised as the longest tasks per
// thread inside that window and what ran in them.
//   node test/browser.mjs trace [out.json]          (after pnpm build)
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('@playwright/test');
const out = process.argv[2];
const s = await serve();
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(s.url + '?fixture=&line=150');
  await page.waitForFunction(() => window.pp?.get().spot && document.querySelector('[data-testid=stage] iframe'));
  await page.waitForTimeout(3000);
  await page.evaluate(() => {
    const p = window.pp;
    const src = p.get().source;
    p.editor.moveCursor(src.split('\n').slice(0, 149).join('\n').length + 1);
    p.editor.focus();
  });
  await page.waitForTimeout(1000);
  await browser.startTracing(page, { categories: ['toplevel', 'devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8.execute', 'blink.user_timing', 'ipc'] });
  await page.evaluate(() => performance.mark('pp-trace-start'));
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => window.pp.metrics.moveMs.length > 0, null, { timeout: 30000 });
  const metrics = await page.evaluate(() => window.pp.metrics);
  await page.waitForTimeout(300);
  const buf = await browser.stopTracing();
  if (out) writeFileSync(out, buf);
  const events = JSON.parse(buf.toString()).traceEvents ?? JSON.parse(buf.toString());
  const names = {};
  for (const e of events) if (e.ph === 'M' && e.name === 'thread_name') names[`${e.pid}:${e.tid}`] = e.args.name;
  const procs = {};
  for (const e of events) if (e.ph === 'M' && e.name === 'process_labels') procs[e.pid] = e.args.labels;
  const start = Math.min(...events.filter((e) => e.ts > 0 && e.ph === 'X').map((e) => e.ts));
  // Every complete event of 10 ms or more, by thread, with the longest of its children named.
  const long = events.filter((e) => e.ph === 'X' && e.dur >= 10_000 && /RunTask|ThreadControllerImpl|FunctionCall|EvaluateScript|v8.callFunction|Layout|UpdateLayoutTree|Paint|RunMicrotasks|ParseHTML|TimerFire|FireAnimationFrame|EventDispatch|HandlePostMessage/.test(e.name));
  long.sort((a, b) => a.ts - b.ts);
  console.log(`move: ${metrics.moveMs.map(Math.round)} ms; split ${JSON.stringify(metrics.moveSplit.map((x) => ({ render: Math.round(x.render), player: Math.round(x.player) })))}; player work ${JSON.stringify(metrics.moveCost)}`);
  for (const e of long.slice(0, 60)) {
    const t = names[`${e.pid}:${e.tid}`] ?? e.tid;
    const what = e.args?.data?.url ? ` ${e.args.data.url.slice(-60)}:${e.args.data.lineNumber ?? ''} ${e.args.data.functionName ?? ''}` : e.args?.data?.type ? ` ${e.args.data.type}` : '';
    console.log(`${((e.ts - start) / 1000).toFixed(1).padStart(8)} ms  ${(e.dur / 1000).toFixed(1).padStart(7)} ms  pid ${e.pid} ${procs[e.pid] ?? ''} ${t}  ${e.name}${what}`);
  }
} finally {
  await browser.close();
  await s.stop();
}
