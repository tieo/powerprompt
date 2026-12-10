// Films what the browser paints around an input: a CDP screencast gives every painted frame with its time, and
// each is scored inside a box by its distance to the last frame before the input and to the last one filmed.
// Element screenshots are no film: while the page builds thumbnails one takes longer than a whole move.
import type { Browser, Page } from '@playwright/test';

export interface Frame {
  /** ms after the input */
  t: number;
  /** mean distance per colour channel (0..255) to the frame before the input, and to the settled one */
  old: number;
  new: number;
}

export interface Film {
  frames: Frame[];
  /** The largest distance between two frames in a row before the input: what the scene's own motion makes. */
  noise: number;
  /** Distance between the frame before the input and the settled one. */
  span: number;
}

const at = (page: Page) => page.evaluate(() => performance.timeOrigin + performance.now());

export async function film(page: Page, box: { x: number; y: number; width: number; height: number }, act: () => Promise<unknown>, ms = 1800): Promise<Film> {
  const cdp = await page.context().newCDPSession(page);
  const shots: { at: number; data: string }[] = [];
  cdp.on('Page.screencastFrame', (f) => {
    shots.push({ at: f.metadata.timestamp! * 1000, data: f.data });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 80, everyNthFrame: 1 });
  await page.waitForTimeout(400);
  const t0 = await at(page);
  await act();
  await page.waitForTimeout(ms);
  await cdp.send('Page.stopScreencast');
  await cdp.detach();
  const before = shots.filter((s) => s.at < t0);
  const after = shots.filter((s) => s.at >= t0);
  if (!before.length || !after.length) throw new Error(`screencast gave ${before.length} frames before the input and ${after.length} after`);
  const scores = await score(page.context().browser()!, [...before.slice(-8), ...after].map((s) => s.data), box, page.viewportSize()!.width, Math.min(8, before.length));
  return {
    frames: after.map((s, i) => ({ t: s.at - t0, ...scores.frames[i] })),
    noise: scores.noise,
    span: scores.span,
  };
}

/** Decodes and compares the frames in a page of their own, so the measured page does none of that work. */
async function score(browser: Browser, data: string[], box: { x: number; y: number; width: number; height: number }, viewWidth: number, nBefore: number) {
  const page = await browser.newPage();
  try {
    return await page.evaluate(
      async ({ data, box, viewWidth, nBefore }) => {
        const pixels = async (d: string) => {
          const img = new Image();
          img.src = 'data:image/jpeg;base64,' + d;
          await img.decode();
          const k = img.naturalWidth / viewWidth;
          const c = new OffscreenCanvas(192, 108);
          const g = c.getContext('2d')!;
          g.drawImage(img, box.x * k, box.y * k, box.width * k, box.height * k, 0, 0, 192, 108);
          return g.getImageData(0, 0, 192, 108).data;
        };
        const all: Uint8ClampedArray[] = [];
        for (const d of data) all.push(await pixels(d));
        const dist = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
          let n = 0;
          for (let i = 0; i < a.length; i += 4) n += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
          return n / (a.length / 4) / 3;
        };
        const old = all[nBefore - 1];
        const last = all[all.length - 1];
        let noise = 0;
        for (let i = 1; i < nBefore; i++) noise = Math.max(noise, dist(all[i - 1], all[i]));
        return {
          frames: all.slice(nBefore).map((x) => ({ old: dist(x, old), new: dist(x, last) })),
          noise,
          span: dist(old, last),
        };
      },
      { data, box, viewWidth, nBefore },
    );
  } finally {
    await page.close();
  }
}

/** When the first frame visibly different from the one before the input was painted, and how many frames show the
 *  move under way: clearly away from both the old and the settled frame. */
export function judge(f: Film) {
  const seen = Math.max(2, 3 * f.noise);
  const first = f.frames.find((x) => x.old > seen);
  const between = f.frames.filter((x) => x.old > 0.15 * f.span && x.new > 0.15 * f.span);
  return {
    startMs: first ? Math.round(first.t) : Infinity,
    between: between.length,
    betweenMs: between.length ? Math.round(between.at(-1)!.t - between[0].t) : 0,
    line: f.frames
      .filter((x) => x.t < 1000)
      .map((x) => `${Math.round(x.t)}:${x.old.toFixed(0)}/${x.new.toFixed(0)}`)
      .join(' '),
  };
}
