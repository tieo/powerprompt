// Opens the client in the state an error report carries, at the reported window size and device pixel ratio, and
// saves a screenshot beside the event file: the proof that a report is enough to see the screen it came from.
//   node test/browser.mjs run test/replay.mjs <event.json> [--build]
// The event is GlitchTip's JSON of it (its API's event endpoint) or the Sentry event as sent. Prints one JSON line:
// the screenshot's path, the size it ran at, the spot reported and replayed, and the boxes that came out different.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('@playwright/test');

/** The snapshot an event carries: Sentry's state context, in the event as sent or as GlitchTip's API returns it. */
export function snapshotIn(e) {
  const s = e?.contexts?.state?.state?.value ?? e?.entries?.find?.((x) => x?.type === 'contexts')?.data?.state?.state?.value ?? (e?.state && e?.window ? e : null);
  return s && typeof s === 'object' && s.state ? s : null;
}

export async function replay(event, out) {
  const snap = snapshotIn(event);
  if (!snap) throw new Error('the event holds no report state (contexts.state.state.value)');
  const w = snap.window;
  const s = await serve();
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({
      viewport: { width: w.w, height: w.h },
      deviceScaleFactor: w.dpr,
      colorScheme: w.scheme ?? 'dark',
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((snap) => (window.__ppReplay = snap), snap);
    await page.goto(s.url + '?replay');
    await page.waitForSelector('.app');
    await page.waitForSelector('[data-testid=stage][data-ready]', { timeout: 15_000 }).catch(() => undefined);
    // The replay moves the cursor and opens the screen 300 ms in; then the stage settles.
    await page.waitForTimeout(2500);
    if (out) await page.screenshot({ path: out });
    const now = await page.evaluate(() => {
      const s = window.pp.get();
      const box = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
      };
      return { spot: s.spot, sourceLength: s.source.length, screen: s.screen, box: Object.fromEntries(['.ed', '.pv', '[data-testid=stage]', '.strip', '.rail', '.cm-scroller'].map((k) => [k, box(k)])) };
    });
    const parts = { editor: '.ed', pane: '.pv', stage: '[data-testid=stage]', strip: '.strip', rail: '.rail', scroller: '.cm-scroller' };
    const differ = {};
    for (const [k, sel] of Object.entries(parts)) {
      const a = snap.boxes?.[k] ?? null;
      const b = now.box[sel];
      const off = !a || !b ? a !== b : ['x', 'y', 'w', 'h'].some((d) => Math.abs(a[d] - b[d]) > 2);
      if (off) differ[k] = { reported: a, replayed: b };
    }
    return {
      screenshot: out ?? null,
      window: { w: w.w, h: w.h, dpr: w.dpr, scheme: w.scheme ?? 'dark' },
      // Pinch zoom (visualViewport.scale) is reported but not replayed; browser zoom is in the dpr.
      pinch: w.zoom,
      spot: { reported: snap.state.spot, replayed: now.spot },
      source: { reported: snap.state.source.length, replayed: now.sourceLength },
      screen: { reported: snap.state.screen, replayed: now.screen },
      differ,
      errors,
    };
  } finally {
    await browser.close();
    await s.stop();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: node test/browser.mjs run test/replay.mjs <event.json>');
    process.exit(2);
  }
  const r = await replay(JSON.parse(readFileSync(file, 'utf8')), file.replace(/\.json$/, '') + '.png');
  console.log(JSON.stringify(r));
}
