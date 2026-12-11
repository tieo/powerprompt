// Puts an element's words into its word element: `.pp-line[data-line]` per line, `.pp-w` per word, `.pp-ch[data-n]`
// per letter with `--i` (letter index) and `--n` on the element (letter count), inline marks as `strong`, `em`,
// `code` and spans. Code lines stay whole text so indentation survives.
import type { Kind, Words } from '@powerprompt/syntax';
import { lineText, toLines, type Line, type Mark } from '../core/lines.js';

const MARK_TAG: Record<Mark['k'], [string, string | null]> = {
  strong: ['strong', null],
  emph: ['em', null],
  code: ['code', null],
  math: ['span', 'pp-math'],
  link: ['span', 'pp-link'],
  ref: ['span', 'pp-ref'],
  term: ['span', 'pp-term'],
};

function markEl(doc: globalThis.Document, m: Mark): HTMLElement {
  const [tag, cls] = MARK_TAG[m.k];
  const e = doc.createElement(tag);
  if (cls) e.className = cls;
  return e;
}

/** Lines of a table element from a prototype result: each line one cell, row by row. */
function fillTable(node: HTMLElement, lines: string[], cols: number) {
  const doc = node.ownerDocument;
  node.style.setProperty('--cols', String(cols));
  let n = 0;
  lines.forEach((text, li) => {
    const L = doc.createElement('span');
    L.className = 'pp-line';
    L.dataset.line = String(li);
    L.dataset.row = String(Math.floor(li / cols));
    L.dataset.col = String(li % cols);
    n = letters(L, [{ text, marks: [] }], n);
    node.append(L);
  });
  return n;
}

/** Appends the runs of one line as words and letters; returns the next letter index. */
function letters(L: HTMLElement, runs: Line['runs'], n: number): number {
  const doc = L.ownerDocument;
  const chars: { ch: string; run: number }[] = [];
  runs.forEach((r, ri) => {
    for (const ch of Array.from(r.text)) chars.push({ ch, run: ri });
  });
  let i = 0;
  while (i < chars.length) {
    if (chars[i].ch === ' ') {
      L.append(doc.createTextNode(' '));
      i++;
      continue;
    }
    const W = doc.createElement('span');
    W.className = 'pp-w';
    let holder: HTMLElement = W;
    let run = -1;
    while (i < chars.length && chars[i].ch !== ' ') {
      if (chars[i].run !== run) {
        run = chars[i].run;
        holder = W;
        for (const m of runs[run].marks) {
          const e = markEl(doc, m);
          holder.append(e);
          holder = e;
        }
      }
      const C = doc.createElement('span');
      C.className = 'pp-ch';
      C.dataset.n = String(n);
      C.style.setProperty('--i', String(n));
      C.textContent = chars[i].ch;
      holder.append(C);
      n++;
      i++;
    }
    L.append(W);
  }
  return n;
}

export interface FillInput {
  kind: Kind;
  words: Words;
  lang?: string | null;
  columns?: number;
}

/** Fills the node and returns the lines it now shows; `shape` may change the lines first (a count in progress). */
export function fill(node: HTMLElement, input: FillInput, shape?: (lines: Line[]) => Line[]): string[] {
  // Built apart, then merged in: what a step leaves unchanged keeps its elements, so their animations run on.
  const fresh = node.ownerDocument.createElement(node.tagName);
  const lines = build(fresh, input, shape);
  merge(node, fresh);
  node.setAttribute('data-pp-kind', input.kind);
  node.style.setProperty('--n', fresh.style.getPropertyValue('--n'));
  if (input.kind === 'table' && input.columns) node.style.setProperty('--cols', String(input.columns));
  return lines;
}

/**
 * Makes `node`'s children equal to `fresh`'s: an old child equal to the new one at its place stays, and so does each
 * equal leading word of a line; everything from the first difference on is the new content.
 */
function merge(node: HTMLElement, fresh: HTMLElement) {
  const old = Array.from(node.childNodes);
  const next = Array.from(fresh.childNodes);
  next.forEach((n, i) => {
    const o = old[i];
    if (o && o.isEqualNode(n)) return;
    if (o instanceof HTMLElement && n instanceof HTMLElement && o.tagName === n.tagName && o.className === n.className && o.className === 'pp-line') {
      sameAttributes(o, n);
      const oc = Array.from(o.childNodes);
      const nc = Array.from(n.childNodes);
      let k = 0;
      while (k < oc.length && k < nc.length && oc[k].isEqualNode(nc[k])) k++;
      for (const c of oc.slice(k)) c.remove();
      o.append(...nc.slice(k));
      return;
    }
    if (o) o.replaceWith(n);
    else node.append(n);
  });
  for (const o of old.slice(next.length)) o.remove();
}

function sameAttributes(o: HTMLElement, n: HTMLElement) {
  for (const a of Array.from(o.attributes)) if (!n.hasAttribute(a.name)) o.removeAttribute(a.name);
  for (const a of Array.from(n.attributes)) if (o.getAttribute(a.name) !== a.value) o.setAttribute(a.name, a.value);
}

function build(node: HTMLElement, input: FillInput, shape?: (lines: Line[]) => Line[]): string[] {
  const doc = node.ownerDocument;
  node.setAttribute('data-pp-kind', input.kind);
  if (input.kind === 'table' && input.columns) {
    const lines = input.words.plain.split('\n');
    node.style.setProperty('--n', String(fillTable(node, lines, input.columns)));
    return lines;
  }
  const source = toLines(input.words, input.kind, input.lang);
  const lines = shape ? shape(source) : source;
  let n = 0;
  lines.forEach((line, li) => {
    const L = doc.createElement('span');
    L.className = 'pp-line';
    L.dataset.line = String(li);
    if (line.block) L.dataset.block = line.block;
    if (line.level != null) L.dataset.level = String(line.level);
    if (line.n != null) L.dataset.enum = String(line.n);
    if (input.kind === 'code') L.textContent = lineText(line);
    else n = letters(L, line.runs, n);
    node.append(L);
  });
  node.style.setProperty('--n', String(n));
  return lines.map(lineText);
}

/** The lines a word element shows now: one per `.pp-line`, else its whole text as one line. */
export function shownLines(node: HTMLElement): string[] {
  const ls = node.querySelectorAll<HTMLElement>(':scope > .pp-line');
  if (!ls.length) return [node.textContent ?? ''];
  return Array.from(ls, (l) => l.textContent ?? '');
}
