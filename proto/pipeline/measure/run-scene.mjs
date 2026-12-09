// Measures one scene render in headless Chromium: steps it with real key presses
// and no network, and per step takes the probe snapshot, a screenshot, the pixel
// facts the look checks need, and (optionally) the page's own in-page capture.
// Afterwards a fresh page applies a text-only edit and steps through again.
import { buildPage } from './page.mjs';
import { mask, colour, shapeStats, diff, png, meanRGB } from './pixels.mjs';

// Ids from labels may hold characters a CSS selector has to escape.
const CSS_ESC = (id) => id.replace(/([^\w-])/g, '\\$1');
// The words on screen at step k: per-state words resolved to the state shown (step k
// shows state k, the last state for any step after it).
function wordsAtStep(words, scene, k) {
  const n = Math.max(1, scene.states.length);
  const st = Math.min(k, n - 1);
  const out = {};
  for (const [id, w] of Object.entries(words || {})) {
    if (Array.isArray(w)) out[id] = w;
    else {
      const keys = Object.keys(w.byState || {}).map(Number).sort((a, b) => a - b);
      const key = keys.filter((x) => x <= st).pop() ?? keys[0];
      out[id] = (w.byState || {})[key] || [];
    }
  }
  return out;
}
const W = 1280;
const H = 720;
const clamp = (b, pad = 0) => {
  // A box partly or wholly off stage is cut to the stage, never to an empty clip.
  const x = Math.min(W - 1, Math.max(0, Math.floor(b.x - pad)));
  const y = Math.min(H - 1, Math.max(0, Math.floor(b.y - pad)));
  return { x, y, width: Math.max(1, Math.min(W, Math.ceil(b.x + b.w + pad)) - x), height: Math.max(1, Math.min(H, Math.ceil(b.y + b.h + pad)) - y) };
};

async function openPage(browser, html) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  // Stepping must work with no model and no network at all.
  await ctx.route('**/*', (r) => (r.request().url().startsWith('data:') ? r.continue() : r.abort()));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message)));
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, errors };
}

const freeze = (page) =>
  page.evaluate(() => {
    for (const a of document.getAnimations()) a.pause();
    if (window.gsap) window.gsap.globalTimeline.pause();
  });
const thaw = (page) =>
  page.evaluate(() => {
    for (const a of document.getAnimations()) a.play();
    if (window.gsap) window.gsap.globalTimeline.resume();
  });

// Shown/hidden pair of a region, hiding the given elements with visibility.
async function pair(page, sel, clip) {
  const shown = await page.screenshot({ clip, timeout: 60000 });
  await page.evaluate((s) => {
    for (const n of document.querySelectorAll(s)) {
      n.dataset.ppVis = n.style.visibility;
      n.style.setProperty('visibility', 'hidden', 'important');
      n.style.setProperty('transition', 'none', 'important');
    }
  }, sel);
  const hidden = await page.screenshot({ clip, timeout: 60000 });
  await page.evaluate((s) => {
    for (const n of document.querySelectorAll(s)) {
      n.style.removeProperty('visibility');
      n.style.removeProperty('transition');
      if (n.dataset.ppVis) n.style.visibility = n.dataset.ppVis;
    }
  }, sel);
  return { shown, hidden };
}

async function jpeg(page, buf, width = 640) {
  return page.evaluate(
    async ({ b64, width }) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + b64;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = width;
      c.height = Math.round((img.height * width) / img.width);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.72);
    },
    { b64: buf.toString('base64'), width },
  );
}

async function inPageCapture(page) {
  return page.evaluate(async () => {
    const t0 = performance.now();
    try {
      const url = await window.modernScreenshot.domToPng(document.querySelector('.pp-stage'), { width: 1280, height: 720, scale: 1 });
      return { url, ms: performance.now() - t0 };
    } catch (e) {
      return { error: String(e && e.message ? e.message : e), ms: performance.now() - t0 };
    }
  });
}

// Facts of the step currently on screen.
async function measureStep(page, data0, opts, k = 0) {
  const data = { ...data0, words: wordsAtStep(data0.words, data0.scene, k) };
  const settleMs = await page.evaluate(() => PPProbe.settle(5000));
  await freeze(page);
  const snap = await page.evaluate(({ scene, words, looks }) => PPProbe.snapshot(scene, words, looks), data);
  const shot = await page.screenshot({ clip: { x: 0, y: 0, width: W, height: H }, timeout: 60000 });
  const step = { settleMs, snap, shot };
  if (snap.visual) {
    const clip = clamp(snap.visual.box, 16);
    try {
      const p = await pair(page, `[data-pp-visual="${snap.visual.key}"]`, clip);
      const mk = mask(p.shown, p.hidden);
      step.shape = { ...shapeStats(mk), ...colour(mk) };
    } catch (err) {
      step.shapeError = String(err.message || err).split('\n')[0];
    }
  }
  step.colours = {};
  for (const e of data.scene.elements) {
    const el = snap.elements[e.id];
    if (!el || !el.box || el.visibleFrac === 0) continue;
    const clip = clamp(el.box, 8);
    let p;
    try {
      p = await pair(page, '#' + CSS_ESC(e.id), clip);
    } catch (err) {
      // A screenshot that fails leaves this element without colour facts; the run goes on.
      step.colourErrors = (step.colourErrors || []).concat(`${e.id}: ${String(err.message || err).split('\n')[0]}`);
      continue;
    }
    step.colours[e.id] = { ...colour(mask(p.shown, p.hidden)), clip };
    if (e.kind === 'code' && el.lines.length > 1) {
      // Line backgrounds with the code's letters made transparent.
      const full = clamp(el.box, 24);
      await page.evaluate((id) => {
        for (const l of document.querySelectorAll('#' + id + ' .pp-line')) {
          l.style.setProperty('color', 'transparent', 'important');
          l.style.setProperty('-webkit-text-fill-color', 'transparent', 'important');
          l.style.setProperty('text-shadow', 'none', 'important');
        }
      }, e.id);
      const bgShot = png(await page.screenshot({ clip: { x: 0, y: 0, width: W, height: H } }));
      await page.evaluate((id) => {
        for (const l of document.querySelectorAll('#' + id + ' .pp-line')) for (const p of ['color', '-webkit-text-fill-color', 'text-shadow']) l.style.removeProperty(p);
      }, e.id);
      step.lineBg = el.lines.map((ln) => (ln.box ? meanRGB(bgShot, { x: full.x, y: ln.box.y + ln.box.h * 0.2, w: full.width, h: ln.box.h * 0.6 }) : null));
    }
  }
  // How the free text the model drew stands out from what lies behind it.
  step.textColours = [];
  for (const t of snap.visualTexts) {
    if (!t.allowed || !t.box || t.box.w < 1) {
      step.textColours.push(null);
      continue;
    }
    const p = await pair(page, t.sel, clamp(t.box, 4));
    step.textColours.push(colour(mask(p.shown, p.hidden, 6)));
  }
  if (opts.capture) {
    const cap = await inPageCapture(page);
    if (cap.url) {
      const buf = Buffer.from(cap.url.split(',')[1], 'base64');
      step.capture = { ms: cap.ms, ...diff(shot, buf), buf };
    } else step.capture = { ms: cap.ms, error: cap.error };
  }
  await thaw(page);
  return step;
}

// Time from a real key press to the player's step change (contract) or to the
// first DOM change (free), read in the page.
async function press(page, key) {
  await page.evaluate(() => {
    window.__ppT = { down: null, change: null };
    document.addEventListener('keydown', () => (window.__ppT.down = performance.now()), { capture: true, once: true });
    const mo = new MutationObserver(() => {
      if (window.__ppT.change == null) window.__ppT.change = performance.now();
      mo.disconnect();
    });
    mo.observe(document.querySelector('.pp-stage'), { attributes: true, childList: true, subtree: true, characterData: true });
  });
  await page.keyboard.press(key);
  await page.waitForTimeout(60);
  return page.evaluate(() => (window.__ppT.down != null && window.__ppT.change != null ? window.__ppT.change - window.__ppT.down : null));
}

export async function measureRun(browser, d, opts = {}) {
  const looks = [d.scene.look, ...d.scene.states.map((s) => s.look), ...d.scene.elements.map((e) => e.look)].filter(Boolean);
  const data = { scene: d.scene, words: d.words, looks };
  const html = buildPage({ scene: d.scene, words: d.words, out: d.out, mode: d.mode, capture: !!opts.capture });
  const { ctx, page, errors } = await openPage(browser, html);
  const res = { mode: d.mode, steps: [], latency: [], errors };
  res.player = await page.evaluate(() => ({ count: player.count, missing: player.missing, violations: player.violations, errors: player.errors.slice() }));
  res.steps.push(await measureStep(page, data, opts));
  const maxSteps = d.mode === 'free' ? 8 : res.player.count;
  for (let k = 1; k < maxSteps; k++) {
    const lat = await press(page, 'ArrowRight');
    const st = await measureStep(page, data, opts, k);
    if (d.mode === 'free') {
      // The model steps itself; a press that changes nothing visible is the end.
      const df = diff(res.steps[res.steps.length - 1].shot, st.shot);
      if (df.frac < 0.002) break;
    }
    res.latency.push(lat);
    res.steps.push(st);
  }
  // One step back must show the step before again.
  if (res.steps.length > 1) {
    await press(page, 'ArrowLeft');
    await page.evaluate(() => PPProbe.settle(5000));
    await freeze(page);
    const back = await page.screenshot({ clip: { x: 0, y: 0, width: W, height: H } });
    res.back = diff(back, res.steps[res.steps.length - 2].shot);
  }
  res.player.errorsAfter = await page.evaluate(() => player.errors.concat(window.__ppErrors));
  for (const st of res.steps) {
    st.jpeg = await jpeg(page, st.shot);
    // Full size for the beauty judges, who judge typography at the size it is shown.
    st.full = await jpeg(page, st.shot, 1280);
  }
  for (const st of res.steps) if (st.capture && st.capture.buf) st.capture.jpeg = await jpeg(page, st.capture.buf);
  await ctx.close();

  if (d.editedWords) res.patch = await measurePatch(browser, d, res.steps.length, looks);
  // Full screenshots stay off the JSON; the look checks read them before it is written.
  Object.defineProperty(res, 'shots', { value: res.steps.map((s) => s.shot), enumerable: false });
  for (const st of res.steps) {
    delete st.shot;
    if (st.capture) delete st.capture.buf;
  }
  return res;
}

// A text-only edit on a fresh page: patch the words, then step through again and
// check the edited words are on screen at every step with nothing new broken.
async function measurePatch(browser, d, steps, looks) {
  const html = buildPage({ scene: d.scene, words: d.words, out: d.out, mode: d.mode });
  const { ctx, page, errors } = await openPage(browser, html);
  await page.evaluate(() => PPProbe.settle(3000));
  const ms = await page.evaluate((w) => {
    const t0 = performance.now();
    player.patch(w);
    return performance.now() - t0;
  }, d.editedWords);
  const per = [];
  for (let k = 0; k < steps; k++) {
    if (k) await press(page, 'ArrowRight');
    await page.evaluate(() => PPProbe.settle(5000));
    const s = await page.evaluate(({ scene, words, looks }) => PPProbe.snapshot(scene, words, looks), { scene: d.scene, words: wordsAtStep(d.editedWords, d.scene, k), looks });
    per.push({ wordsMismatch: s.wordsMismatch, clipped: s.clipped.length });
  }
  const errs = await page.evaluate(() => player.errors.concat(window.__ppErrors));
  await ctx.close();
  return { ms, per, ok: per.every((p) => !p.wordsMismatch.length), errors: errs.concat(errors), modelCalls: 0 };
}
