// What the editor shows beside the source: a rail in the gutter per scene (its update status), an icon on a scene's
// first line, the lines of the step on stage, problem and parse error chips at the end of their line with a wavy
// underline under what they concern, and the Typst highlighting in the client's colours.
import { RangeSetBuilder, StateEffect, StateField, type Extension } from '@codemirror/state';
import { Decoration, EditorView, GutterMarker, ViewPlugin, WidgetType, gutter, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { HighlightStyle, Language, defineLanguageFacet, syntaxHighlighting } from '@codemirror/language';
import { styleTags, tags as t } from '@lezer/highlight';
import { typstLezerHighlighting, typstParser, typstTags } from 'codemirror-lang-typst/lezer';

export type SceneStatus = 'work' | 'prob' | 'err' | 'stale' | 'done' | null;

export interface Marks {
  /** 1-based line ranges of every scene. */
  scenes: { id: string; from: number; to: number; status: SceneStatus; current: boolean }[];
  /** 1-based lines of the step on stage. */
  step: [number, number] | null;
  chips: { line: number; kind: 'warn' | 'err'; text: string; problem?: string }[];
  /** Offsets into the text. */
  squiggles: { from: number; to: number; kind: 'warn' | 'err'; problem?: string }[];
  /** Lines lit because their problem is hovered on the stage. */
  lit: number[];
}

export const NO_MARKS: Marks = { scenes: [], step: null, chips: [], squiggles: [], lit: [] };

export const setMarks = StateEffect.define<Marks>();

export const marksField = StateField.define<Marks>({
  create: () => NO_MARKS,
  update(v, tr) {
    for (const e of tr.effects) if (e.is(setMarks)) return e.value;
    return v;
  },
});

// ---- gutter: rail and icon ----

const ICON: Record<string, string> = {
  // Lucide paths (loader-circle, circle-x, circle-dashed, triangle-alert), as the gutter draws outside React.
  work: '<path d="M21 12a9 9 0 1 1-6.219-8.56"/>',
  err: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
  stale: '<path d="M10.1 2.182a10 10 0 0 1 3.8 0"/><path d="M13.9 21.818a10 10 0 0 1-3.8 0"/><path d="M17.609 3.721a10 10 0 0 1 2.69 2.7"/><path d="M2.182 13.9a10 10 0 0 1 0-3.8"/><path d="M20.279 17.609a10 10 0 0 1-2.7 2.69"/><path d="M21.818 10.1a10 10 0 0 1 0 3.8"/><path d="M3.721 6.391a10 10 0 0 1 2.7-2.69"/><path d="M6.391 20.279a10 10 0 0 1-2.69-2.7"/>',
  prob: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
};

class RailMarker extends GutterMarker {
  constructor(
    readonly rail: string,
    readonly icon: string,
  ) {
    super();
  }
  eq(o: RailMarker) {
    return o.rail === this.rail && o.icon === this.icon;
  }
  toDOM() {
    const el = document.createElement('span');
    el.className = 'pp-gut';
    el.innerHTML = `<span class="rl ${this.rail}"></span><span class="mk ${this.icon}">${
      this.icon ? `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[this.icon]}</svg>` : ''
    }</span>`;
    return el;
  }
}

const markerCache = new Map<string, RailMarker>();
const marker = (rail: string, icon: string) => {
  const k = `${rail}|${icon}`;
  let m = markerCache.get(k);
  if (!m) markerCache.set(k, (m = new RailMarker(rail, icon)));
  return m;
};

const railGutter = gutter({
  class: 'pp-rail',
  lineMarker(view, line) {
    const m = view.state.field(marksField);
    const n = view.state.doc.lineAt(line.from).number;
    const s = m.scenes.find((x) => n >= x.from && n <= x.to);
    let icon = '';
    if (s && s.from === n && (s.status === 'work' || s.status === 'err' || s.status === 'stale')) icon = s.status;
    if (m.chips.some((c) => c.line === n && c.kind === 'warn')) icon = 'prob';
    const rail = !s ? '' : s.status && s.status !== 'done' ? s.status : s.current ? 'curs' : 'in';
    return rail || icon ? marker(rail, icon) : null;
  },
  lineMarkerChange: (u) => u.transactions.some((tr) => tr.effects.some((e) => e.is(setMarks))),
  initialSpacer: () => marker('', ''),
});

// ---- line backgrounds, chips, squiggles ----

class Chip extends WidgetType {
  constructor(
    readonly kind: 'warn' | 'err',
    readonly text: string,
    readonly problem?: string,
  ) {
    super();
  }
  eq(o: Chip) {
    return o.kind === this.kind && o.text === this.text && o.problem === this.problem;
  }
  toDOM() {
    const b = document.createElement(this.problem ? 'button' : 'span');
    b.className = `lchip ${this.kind}`;
    if (this.problem) {
      b.dataset.problem = this.problem;
      (b as HTMLButtonElement).type = 'button';
    }
    b.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[this.kind === 'err' ? 'err' : 'prob']}</svg>`;
    b.append(document.createTextNode(this.text));
    return b;
  }
  ignoreEvent() {
    return false;
  }
}

const decorations = EditorView.decorations.compute([marksField, 'doc'], (state) => {
  const m = state.field(marksField);
  const doc = state.doc;
  const ranges: { from: number; to: number; d: Decoration }[] = [];
  const line = (n: number) => (n >= 1 && n <= doc.lines ? doc.line(n) : null);
  if (m.step) for (let n = m.step[0]; n <= m.step[1]; n++) {
    const l = line(n);
    if (l) ranges.push({ from: l.from, to: l.from, d: Decoration.line({ class: 'pp-st' }) });
  }
  for (const n of m.lit) {
    const l = line(n);
    if (l) ranges.push({ from: l.from, to: l.from, d: Decoration.line({ class: 'pp-lit' }) });
  }
  for (const s of m.squiggles) {
    const from = Math.max(0, Math.min(s.from, doc.length));
    const to = Math.max(from, Math.min(s.to, doc.length));
    if (to > from) ranges.push({ from, to, d: Decoration.mark({ class: `sq ${s.kind}`, attributes: s.problem ? { 'data-problem': s.problem } : undefined }) });
  }
  for (const c of m.chips) {
    const l = line(c.line);
    if (l) ranges.push({ from: l.to, to: l.to, d: Decoration.widget({ widget: new Chip(c.kind, c.text, c.problem), side: 1 }) });
  }
  ranges.sort((a, b) => a.from - b.from || a.d.startSide - b.d.startSide);
  const b = new RangeSetBuilder<Decoration>();
  for (const r of ranges) b.add(r.from, r.to, r.d);
  return b.finish();
});

/** Wrapped lines continue under their own text, two characters in, as the mock sets them. */
const hanging = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = this.build(view);
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.viewportChanged) this.decorations = this.build(u.view);
    }
    build(view: EditorView) {
      const b = new RangeSetBuilder<Decoration>();
      for (const { from, to } of view.visibleRanges)
        for (let pos = from; pos <= to; ) {
          const l = view.state.doc.lineAt(pos);
          const ind = l.text.match(/^\s*/)![0].length;
          b.add(l.from, l.from, Decoration.line({ attributes: { style: `padding-left:calc(8px + ${ind + 2}ch);text-indent:-${ind + 2}ch` } }));
          pos = l.to + 1;
        }
      return b.finish();
    }
  },
  { decorations: (v) => v.decorations },
);

// ---- Typst ----

/** Typst's Lezer parser, with named argument keys (look:) told apart from plain identifiers. */
const typst = new Language(
  defineLanguageFacet({ commentTokens: { line: '//', block: { open: '/*', close: '*/' } } }),
  typstParser.configure([typstLezerHighlighting, styleTags({ 'Named/Ident': t.propertyName, Label: t.labelName })]),
  [],
  'typst',
);

const highlight = HighlightStyle.define([
  { tag: t.comment, color: 'var(--t-cm)', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), typstTags.interpolated], color: 'var(--t-fn)' },
  { tag: t.string, color: 'var(--t-st)' },
  { tag: [t.escape, t.labelName], color: 'var(--t-lb)' },
  { tag: t.propertyName, color: 'var(--t-ky)' },
  { tag: t.heading, color: 'var(--t-hd)', fontWeight: '700' },
  { tag: [t.punctuation, t.paren], color: 'var(--t-br)' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: [t.monospace, typstTags.listMarker], color: 'var(--t-cm)' },
  { tag: [t.number, t.bool, t.keyword], color: 'var(--t-ky)' },
  { tag: t.invalid, color: 'var(--err)' },
]);

export const ppEditor = (): Extension => [typst, syntaxHighlighting(highlight), marksField, railGutter, decorations, hanging];
