// Checks that the screen is drawn as the layout says, reported even when no code threw: an editor line far taller
// than its text, lines CodeMirror left undrawn inside the visible box, a visible box with no text drawn, a part of
// the preview reaching beyond its pane or the page scrolling sideways, a step strip or scene row missing where the
// layout model gives it room, and a box growing round after round. Run once layout has settled after load, on
// resize, on zoom and every 5 s idle; a finding counts only when it still holds a second later (a move or a resize in
// flight passes through states that are fine once it ends), and each kind is sent once per page load.
import type { Store } from '../app/store';
import { paneLayout } from '../screens/Workspace';
import { reporter } from './report';
import { boxes, boxOf, editorView, windowNow, type Box } from './state';

export interface Finding {
  kind: 'editor-line-tall' | 'editor-gap' | 'editor-blank' | 'overflow' | 'missing-stage' | 'missing-strip' | 'missing-rail' | 'growing';
  /** The once-per-load key: the kind, with the part for overflow. */
  key: string;
  message: string;
  data: Record<string, unknown>;
}

const overlaps = (a: DOMRect, b: DOMRect) => a.bottom > b.top && a.top < b.bottom && a.right > b.left && a.left < b.right;
const nonBlank = (s: string) => /\S/.test(s);

/** The editor: lines far taller than their text, undrawn lines in view, a view with text but none drawn. */
export function editorFindings(): Finding[] {
  const view = editorView();
  if (!view) return [];
  const sc = view.scrollDOM.getBoundingClientRect();
  if (sc.width < 1 || sc.height < 1) return [];
  const out: Finding[] = [];
  const lh = view.defaultLineHeight;
  const lines = [...view.contentDOM.querySelectorAll<HTMLElement>(':scope > .cm-line')];
  const visible = lines.filter((el) => overlaps(el.getBoundingClientRect(), sc));
  const numberOf = (el: HTMLElement) => {
    try {
      return view.state.doc.lineAt(view.posAtDOM(el)).number;
    } catch {
      return null;
    }
  };
  for (const el of visible) {
    const r = el.getBoundingClientRect();
    const len = el.textContent?.length ?? 0;
    if (r.height > 6 * lh && len < 200) {
      const cs = getComputedStyle(el);
      out.push({
        kind: 'editor-line-tall',
        key: 'editor-line-tall',
        message: `editor line ${Math.round(r.height)} px tall for ${len} characters`,
        data: {
          line: numberOf(el),
          height: Math.round(r.height),
          lineHeight: lh,
          length: len,
          // The hanging indent's decoration (editor/marks.ts) as set and as computed.
          style: el.getAttribute('style'),
          computed: { paddingLeft: cs.paddingLeft, paddingRight: cs.paddingRight, textIndent: cs.textIndent, width: cs.width, whiteSpace: cs.whiteSpace, fontSize: cs.fontSize, fontFamily: cs.fontFamily, lineHeight: cs.lineHeight, wordBreak: cs.wordBreak },
          charWidth: view.defaultCharacterWidth,
          lineBox: boxOf(el),
        },
      });
      break;
    }
  }
  for (const gap of view.dom.querySelectorAll<HTMLElement>('.cm-gap')) {
    const g = gap.getBoundingClientRect();
    const seen = Math.min(g.bottom, sc.bottom) - Math.max(g.top, sc.top);
    if (seen > lh) {
      out.push({
        kind: 'editor-gap',
        key: 'editor-gap',
        message: `${Math.round(seen)} px of undrawn editor lines in view`,
        data: { gap: boxOf(gap), inView: Math.round(seen), viewport: view.viewport, visibleRanges: view.visibleRanges.map((r) => ({ from: r.from, to: r.to })) },
      });
      break;
    }
  }
  const textInView = view.visibleRanges.some((r) => nonBlank(view.state.sliceDoc(r.from, r.to)));
  if (textInView) {
    const withText = visible.filter((el) => nonBlank(el.textContent ?? ''));
    // Text counts as drawn where the browser gives its letters a box inside the visible area.
    const drawn = withText.filter((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return [...range.getClientRects()].some((q) => q.width > 0 && q.height > 0 && overlaps(q, sc));
    });
    if (!drawn.length)
      out.push({
        kind: 'editor-blank',
        key: 'editor-blank',
        message: `editor shows no text where the source has some (${visible.length} lines in view, ${withText.length} with text)`,
        data: { linesInView: visible.length, withText: withText.length, viewport: view.viewport, visibleRanges: view.visibleRanges.map((r) => ({ from: r.from, to: r.to })) },
      });
  }
  return out;
}

/** The preview: parts beyond the pane, the page scrolling sideways, parts the layout model has room for missing. */
/** How long the spot must have stood still before a missing strip or scene row counts: they follow a move to another
 *  scene only after the stage's move has played (THUMBS_AFTER_MS, 800 ms), and show nothing in between where the scene
 *  before had a single step. */
export const SETTLE_MS = 2000;

export function previewFindings(store: Store, stillFor = Infinity): Finding[] {
  const out: Finding[] = [];
  const doc = document.documentElement;
  if (doc.scrollWidth > innerWidth + 1)
    out.push({ kind: 'overflow', key: 'overflow:page', message: `page ${doc.scrollWidth} px wide in a ${innerWidth} px window`, data: { part: 'page', scrollWidth: doc.scrollWidth } });
  const s = store.get();
  const pv = document.querySelector<HTMLElement>('.body .pv');
  if (s.screen !== 'workspace' || !pv || pv.classList.contains('center')) return out;
  const p = pv.getBoundingClientRect();
  if (p.width < 1 || p.height < 1) return out;
  for (const [part, sel] of [['stage', '[data-testid=stage]'], ['strip', '.strip'], ['rail', '.rail']] as const) {
    const el = pv.querySelector(sel);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    const beyond = { left: p.left - r.left, right: r.right - p.right, top: p.top - r.top, bottom: r.bottom - p.bottom };
    const worst = Object.entries(beyond).sort((a, b) => b[1] - a[1])[0];
    if (worst[1] > 1)
      out.push({ kind: 'overflow', key: `overflow:${part}`, message: `${part} reaches ${Math.round(worst[1])} px beyond the preview pane (${worst[0]})`, data: { part, beyond, partBox: boxOf(el) } });
  }
  const scene = s.good.scenes.find((x) => x.id === s.spot?.scene);
  if (scene && stillFor >= SETTLE_MS) {
    const L = paneLayout({ width: Math.round(p.width), height: Math.round(p.height) }, scene.states, s.good.scenes.length - 1);
    const stage = pv.querySelector('[data-testid=stage]')?.getBoundingClientRect();
    if (!stage || !stage.width || !stage.height)
      out.push({ kind: 'missing-stage', key: 'missing-stage', message: 'the current slide has no visible area', data: { layout: L } });
    if (L.thumb > 0 && scene.states >= 2 && !pv.querySelector('.strip'))
      out.push({ kind: 'missing-strip', key: 'missing-strip', message: `no step strip for a scene of ${scene.states} steps, layout gives it ${L.thumb} px`, data: { layout: L, states: scene.states } });
    if (L.tiles > 0 && s.settings.endpoint && !pv.querySelector('.rail'))
      out.push({ kind: 'missing-rail', key: 'missing-rail', message: `no scene row, layout gives it ${L.tiles} tiles`, data: { layout: L } });
  }
  return out;
}

/** The numbers every layout event carries beside its own. */
export function measured(store: Store) {
  const s = store.get();
  const pv = document.querySelector('.body .pv');
  const scene = s.good.scenes.find((x) => x.id === s.spot?.scene);
  const pb = pv?.getBoundingClientRect();
  return {
    window: windowNow(),
    boxes: boxes(),
    editorWidth: document.querySelector('.ed')?.getBoundingClientRect().width ?? null,
    settingsEditorWidth: s.settings.editorWidth,
    layout: pb && scene ? paneLayout({ width: Math.round(pb.width), height: Math.round(pb.height) }, scene.states, s.good.scenes.length - 1) : null,
    scene: s.spot?.scene ?? null,
    step: s.spot?.step ?? null,
    screen: s.screen,
  };
}

/** Parts watched for a size growing round after round. */
const GROWING = ['.app', '.top', '.body', '.ed', '.cm-editor', '.pv', '[data-testid=stage]', '.strip', '.rail'];
/** Rounds in a row, and the time they must fall within. */
const ROUNDS = 8;
const WITHIN_MS = 2000;

export function startChecks(store: Store, opts: { idleMs?: number; confirmMs?: number } = {}) {
  const idleMs = opts.idleMs ?? 5000;
  const confirmMs = opts.confirmMs ?? 1000;
  /** Findings seen once, by key, waiting for the second look. */
  const seen = new Map<string, number>();
  let confirmTimer = 0;
  // When the spot last changed, for the parts that follow it with a delay.
  let spotAt = performance.now();
  let spotKey = '';
  const offSpot = store.subscribe(() => {
    const sp = store.get().spot;
    const k = `${sp?.scene}|${sp?.step}`;
    if (k !== spotKey) {
      spotKey = k;
      spotAt = performance.now();
    }
  });

  const send = (f: Finding) =>
    reporter.once(f.key, {
      kind: 'layout',
      message: f.message,
      fingerprint: ['layout', f.key],
      tags: { check: f.kind },
      data: { check: f.kind, ...f.data, ...measured(store) },
    });

  const run = (reason: string) => {
    if (reporter.status === 'off') return;
    watchGrowth();
    let found: Finding[];
    try {
      found = [...editorFindings(), ...previewFindings(store, performance.now() - spotAt)];
    } catch (e) {
      // A check that throws is itself a fault to see, once.
      reporter.once('check-failed', { kind: 'error', error: e, message: `layout check failed: ${String(e)}`, tags: { mechanism: 'check' } });
      return;
    }
    const now = performance.now();
    const keys = new Set(found.map((f) => f.key));
    for (const k of [...seen.keys()]) if (!keys.has(k)) seen.delete(k);
    let waiting = false;
    for (const f of found) {
      const first = seen.get(f.key);
      if (first != null && now - first >= confirmMs * 0.9) send(f);
      else {
        if (first == null) seen.set(f.key, now);
        waiting = true;
      }
    }
    if (waiting && !confirmTimer) confirmTimer = window.setTimeout(() => ((confirmTimer = 0), run(`${reason}, again`)), confirmMs);
  };

  // A size growing round after round: ResizeObserver rounds per part while the window keeps its size.
  const growth = new Map<Element, { w: number; h: number; at: number[]; win: string; sizes: string[] }>();
  const ro = new ResizeObserver((entries) => {
    const win = `${innerWidth}x${innerHeight}`;
    const now = performance.now();
    for (const e of entries) {
      const b = e.borderBoxSize?.[0];
      const w = b ? b.inlineSize : e.contentRect.width;
      const h = b ? b.blockSize : e.contentRect.height;
      const g = growth.get(e.target);
      if (!g) {
        growth.set(e.target, { w, h, at: [], win, sizes: [] });
        continue;
      }
      const grew = g.win === win && (w > g.w + 0.5 || h > g.h + 0.5) && w >= g.w - 0.5 && h >= g.h - 0.5;
      g.at = grew ? [...g.at, now].slice(-ROUNDS) : [];
      g.sizes = grew ? [...g.sizes, `${Math.round(w)}x${Math.round(h)}`].slice(-ROUNDS) : [];
      Object.assign(g, { w, h, win });
      if (g.at.length >= ROUNDS && g.at[g.at.length - 1] - g.at[0] <= WITHIN_MS) {
        const part = GROWING.find((sel) => e.target.matches(sel)) ?? e.target.tagName.toLowerCase();
        reporter.once('growing', {
          kind: 'layout',
          message: `${part} grew ${ROUNDS} rounds in a row`,
          fingerprint: ['layout', 'growing'],
          tags: { check: 'growing' },
          data: { check: 'growing', part, sizes: g.sizes, ms: Math.round(g.at[g.at.length - 1] - g.at[0]), ...measured(store) },
        });
      }
    }
  });
  const watched = new Set<Element>();
  const watchGrowth = () => {
    for (const sel of GROWING)
      for (const el of document.querySelectorAll(sel))
        if (!watched.has(el)) {
          watched.add(el);
          ro.observe(el);
        }
    for (const el of [...watched])
      if (!el.isConnected) {
        ro.unobserve(el);
        watched.delete(el);
        growth.delete(el);
      }
  };

  const later = (fn: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 1000 }) : setTimeout(fn, 0));
  // A window resize and the visual viewport's both land here; it is a zoom where the device pixel ratio (browser
  // zoom) or the visual viewport's scale (pinch) changed since the last reading.
  let resizeTimer = 0;
  let last = { dpr: devicePixelRatio, scale: window.visualViewport?.scale ?? 1 };
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      const w = windowNow();
      const b = boxes();
      const reason = w.dpr !== last.dpr || w.zoom !== last.scale ? 'zoom' : 'resize';
      last = { dpr: w.dpr, scale: w.zoom };
      reporter.trail.add({ category: 'layout', message: reason, data: { window: `${w.w}x${w.h}`, dpr: w.dpr, zoom: w.zoom, pane: b.pane, stage: b.stage, editor: b.editor } });
      run(reason);
    }, 300);
  };
  addEventListener('resize', onResize);
  window.visualViewport?.addEventListener('resize', onResize);
  const idle = window.setInterval(() => document.visibilityState === 'visible' && later(() => run('idle')), idleMs);

  // Once the stage's player has started (or 5 s have passed), after the frame that follows.
  let settleTimer = 0;
  const start = performance.now();
  const settle = () => {
    if (document.querySelector('[data-testid=stage][data-ready]') || performance.now() - start > 5000) requestAnimationFrame(() => later(() => run('load')));
    else settleTimer = window.setTimeout(settle, 200);
  };
  settle();

  return {
    run,
    stop() {
      removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      clearInterval(idle);
      clearTimeout(settleTimer);
      clearTimeout(resizeTimer);
      clearTimeout(confirmTimer);
      ro.disconnect();
      offSpot();
    },
  };
}

export type { Box };
