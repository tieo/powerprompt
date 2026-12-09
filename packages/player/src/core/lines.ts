// Turns an element's words into the lines the player shows: block items (headings, list items) start lines, line
// and paragraph breaks end them, smart quotes get the glyph of the language. Pure, so checks can compute what an
// element must show without a page.
import type { Inline, Kind, Words } from '@powerprompt/syntax';

export type Mark =
  | { k: 'strong' }
  | { k: 'emph' }
  | { k: 'code' }
  | { k: 'math' }
  | { k: 'link' }
  | { k: 'ref' }
  | { k: 'term' };

export interface Run {
  text: string;
  marks: Mark[];
}

export interface Line {
  /** What started the line: a heading, a list item, an enum item, a term item, or nothing. */
  block?: 'heading' | 'list' | 'enum' | 'term';
  level?: number;
  n?: number | null;
  runs: Run[];
}

const QUOTES: Record<string, [string, string, string, string]> = {
  // double open, double close, single open, single close
  de: ['„', '“', '‚', '‘'],
  en: ['“', '”', '‘', '’'],
  fr: ['« ', ' »', '‹ ', ' ›'],
  it: ['«', '»', '“', '”'],
  es: ['«', '»', '“', '”'],
  nl: ['“', '”', '‘', '’'],
  sv: ['”', '”', '’', '’'],
  da: ['»', '«', '›', '‹'],
  pl: ['„', '”', '‚', '’'],
  cs: ['„', '“', '‚', '‘'],
  ru: ['«', '»', '„', '“'],
  ja: ['「', '」', '『', '』'],
  zh: ['“', '”', '‘', '’'],
};

export function quoteGlyphs(lang: string | null | undefined) {
  const base = (lang || 'en').toLowerCase().split(/[-_]/)[0];
  return QUOTES[base] ?? QUOTES.en;
}

// A quote opens after nothing, a space, an opening bracket, a hyphen or a dash.
const OPENS_AFTER = /[\s([{\u2014\u2013-]/;

/** Splits words into lines. `code` elements keep their text verbatim, one line per source line. */
export function toLines(words: Words, kind: Kind, lang?: string | null, quotes = quoteGlyphs(lang)): Line[] {
  if (kind === 'code') return words.plain.split('\n').map((l) => ({ runs: l ? [{ text: l, marks: [] }] : [] }));
  const q = quotes;
  const lines: Line[] = [];
  let cur: Line = { runs: [] };
  let open = false; // whether `cur` holds anything or was started by a block or a break
  const newline = () => {
    lines.push(cur);
    cur = { runs: [] };
    open = false;
  };
  const lastChar = () => {
    for (let i = cur.runs.length - 1; i >= 0; i--) if (cur.runs[i].text) return cur.runs[i].text.slice(-1);
    return '';
  };
  const push = (text: string, marks: Mark[]) => {
    text.split('\n').forEach((p, i) => {
      if (i > 0) newline();
      if (p) {
        cur.runs.push({ text: p, marks });
        open = true;
      }
    });
  };
  const block = (b: Line['block'], extra: Partial<Line>, body: () => void) => {
    if (open) newline();
    cur.block = b;
    Object.assign(cur, extra);
    open = true;
    body();
    newline();
  };
  const walk = (nodes: Inline[], marks: Mark[]) => {
    for (const n of nodes) {
      switch (n.t) {
        case 'text':
          push(n.v, marks);
          break;
        case 'br':
          newline();
          open = true;
          break;
        case 'par':
          if (open || cur.runs.length) newline();
          lines.push({ runs: [] });
          open = false;
          break;
        case 'strong':
          walk(n.c, [...marks, { k: 'strong' }]);
          break;
        case 'emph':
          walk(n.c, [...marks, { k: 'emph' }]);
          break;
        case 'heading':
          block('heading', { level: n.level }, () => walk(n.c, marks));
          break;
        case 'listItem':
          block('list', {}, () => walk(n.c, marks));
          break;
        case 'enumItem':
          block('enum', { n: n.n }, () => walk(n.c, marks));
          break;
        case 'termItem':
          block('term', {}, () => {
            walk(n.term, [...marks, { k: 'term' }]);
            push(': ', marks);
            walk(n.c, marks);
          });
          break;
        case 'quote': {
          const prev = lastChar();
          const opening = prev === '' || OPENS_AFTER.test(prev);
          push(n.double ? (opening ? q[0] : q[1]) : opening ? q[2] : q[3], marks);
          break;
        }
        case 'sym':
          push(n.v, marks);
          break;
        case 'code':
          push(n.v, [...marks, { k: 'code' }]);
          break;
        case 'math':
          push(n.v, [...marks, { k: 'math' }]);
          break;
        case 'link':
          push(n.v, [...marks, { k: 'link' }]);
          break;
        case 'ref':
          push('@' + n.v, [...marks, { k: 'ref' }]);
          break;
      }
    }
  };
  walk(words.inline, []);
  if (open || cur.runs.length) lines.push(cur);
  return lines;
}

export const lineText = (l: Line) => l.runs.map((r) => r.text).join('');

/** The lines an element must show, as text. */
export function expectedLines(words: Words, kind: Kind, lang?: string | null, quotes = quoteGlyphs(lang)): string[] {
  return toLines(words, kind, lang, quotes).map(lineText);
}
