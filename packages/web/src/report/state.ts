// What an event carries to replay the screen: the store's state, the measured boxes of the page and a summary of
// the editor's drawn lines. test/replay.mjs loads it back.
import { EditorView } from '@codemirror/view';
import type { AppState, Store } from '../app/store';
import { BUILD } from './report';

export type Box = { x: number; y: number; w: number; h: number };

const r1 = (n: number) => Math.round(n * 10) / 10;
export const boxOf = (el: Element | null): Box | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r1(r.x), y: r1(r.y), w: r1(r.width), h: r1(r.height) };
};

/** The parts of the page the layout is made of; a part not on screen is null. */
export const PARTS: Record<string, string> = {
  app: '.app',
  top: '.top',
  body: '.body',
  editor: '.ed',
  cmEditor: '.cm-editor',
  scroller: '.cm-scroller',
  content: '.cm-content',
  gutters: '.cm-gutters',
  pane: '.pv',
  toolbar: '.pv > :first-child',
  stage: '[data-testid=stage]',
  strip: '.strip',
  rail: '.rail',
  present: '.pres',
};

export function boxes(): Record<string, Box | null> {
  const out: Record<string, Box | null> = {};
  for (const [k, sel] of Object.entries(PARTS)) out[k] = boxOf(document.querySelector(sel));
  return out;
}

export function windowNow() {
  const vv = window.visualViewport;
  return {
    w: innerWidth,
    h: innerHeight,
    dpr: devicePixelRatio,
    zoom: vv?.scale ?? 1,
    visual: vv ? { w: r1(vv.width), h: r1(vv.height), x: r1(vv.offsetLeft), y: r1(vv.offsetTop), scale: vv.scale } : null,
    scroll: { x: scrollX, y: scrollY, w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight },
    ua: navigator.userAgent,
    scheme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  };
}

export const editorView = (): EditorView | null => {
  const el = document.querySelector('.cm-editor');
  return el ? EditorView.findFromDOM(el as HTMLElement) : null;
};

/** The editor's measures and each drawn line with its number, box and text length (at most 200). */
export function editorSummary() {
  const view = editorView();
  if (!view) return null;
  const lines: { n: number | null; y: number; h: number; len: number }[] = [];
  for (const el of [...view.contentDOM.querySelectorAll(':scope > .cm-line')].slice(0, 200)) {
    const b = boxOf(el)!;
    let n: number | null = null;
    try {
      n = view.state.doc.lineAt(view.posAtDOM(el)).number;
    } catch {
      // A line the view is replacing right now has no position.
    }
    lines.push({ n, y: b.y, h: b.h, len: el.textContent?.length ?? 0 });
  }
  const gutter = [...view.dom.querySelectorAll('.cm-lineNumbers .cm-gutterElement')].slice(0, 200).map((el) => ({ text: el.textContent, ...boxOf(el)! }));
  return {
    lineHeight: view.defaultLineHeight,
    charWidth: view.defaultCharacterWidth,
    contentHeight: view.contentHeight,
    scrollTop: view.scrollDOM.scrollTop,
    docLines: view.state.doc.lines,
    docLength: view.state.doc.length,
    viewport: view.viewport,
    visibleRanges: view.visibleRanges.map((r) => ({ from: r.from, to: r.to })),
    gaps: [...view.contentDOM.querySelectorAll('.cm-gap')].map((el) => boxOf(el)),
    lines,
    gutter,
  };
}

/** Short content hash, so a replay can tell whether a result it holds is the one the report saw. */
export function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** The store's state as data: the API key left out, results as id, hash and length. */
export function stateOf(s: AppState) {
  return {
    name: s.name,
    source: s.source,
    cursor: s.cursor,
    spot: s.spot,
    errors: s.errors.map((e) => ({ code: e.code, message: e.message, range: e.range })),
    scenes: s.good.scenes.map((sc) => ({ id: sc.id, states: sc.states })),
    results: Object.fromEntries(
      Object.entries(s.results).map(([id, r]) => {
        const all = JSON.stringify(r ?? null);
        return [id, { hash: hash(all), length: all.length }];
      }),
    ),
    versions: Object.fromEntries(Object.entries(s.versions).map(([id, v]) => [id, v.length])),
    runs: s.runs.length,
    updates: s.updates,
    problems: s.problems,
    settings: { ...s.settings, apiKey: s.settings.apiKey ? '(set)' : '' },
    spend: s.spend,
    screen: s.screen,
    overlay: s.overlay,
    problem: s.problem,
    hover: s.hover,
    details: s.details,
    dirty: s.dirty,
    place: s.place,
    storageError: s.storageError,
    link: s.link,
  };
}

export type Snapshot = ReturnType<typeof snapshotOf>;

export function snapshotOf(store: Store) {
  return {
    v: 1,
    build: BUILD,
    at: new Date().toISOString(),
    page: location.pathname + location.search,
    window: windowNow(),
    boxes: boxes(),
    editor: editorSummary(),
    state: stateOf(store.get()),
  };
}
