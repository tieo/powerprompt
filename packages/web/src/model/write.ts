// Edits the script makes, as changes of the source text: the words of a step, a look at any level, a step or scene
// added, removed or moved, words marked as a span. Each returns the whole new source; the editor applies it as one
// change, so undo, the folder and VS Code's document all see an ordinary edit.
import type { Chapter, Document, Element, Range, Scene } from '@powerprompt/syntax';

/** A part of the source: [from, to) in UTF-16 offsets. */
export interface Part {
  from: number;
  to: number;
}

const splice = (src: string, p: Part, text: string) => src.slice(0, p.from) + text + src.slice(p.to);

/** Indentation of the line holding `at`. */
export function indentAt(src: string, at: number): string {
  const ls = src.lastIndexOf('\n', at - 1) + 1;
  return /^[ \t]*/.exec(src.slice(ls))![0];
}

/** Index just past a string literal starting at `i` (on its opening quote). */
function skipString(src: string, i: number): number {
  for (let j = i + 1; j < src.length; j++) {
    if (src[j] === '\\') j++;
    else if (src[j] === '"') return j + 1;
  }
  return src.length;
}

/** Index just past the bracket group opening at `i`; nested groups, escapes and strings in parens are skipped. */
function skipGroup(src: string, i: number): number {
  const open = src[i];
  const close = open === '(' ? ')' : ']';
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (c === '\\') {
      j++;
      continue;
    }
    if (open === '(' && c === '"') {
      j = skipString(src, j) - 1;
      continue;
    }
    if (c === open) depth++;
    else if (c === close && --depth === 0) return j + 1;
  }
  return src.length;
}

/** The head of a call at `start` (`#name(args)`): where its args open and close, and where its body `[` is. */
export function callParts(src: string, start: number): { name: Part; args: Part | null; body: Part | null } {
  // The parser's ranges of calls start at the name, after the `#`.
  if (src[start] === '#') start++;
  let i = start;
  while (i < src.length && /[\w.-]/.test(src[i])) i++;
  const name = { from: start, to: i };
  let args: Part | null = null;
  if (src[i] === '(') {
    const end = skipGroup(src, i);
    args = { from: i, to: end };
    i = end;
  }
  let body: Part | null = null;
  if (src[i] === '[') body = { from: i + 1, to: skipGroup(src, i) - 1 };
  return { name, args, body };
}

/** The inner text of a call's `[...]`, or of a fenced code block between its fence lines. */
export function bodyOf(src: string, el: { kind: string; range: Range }): Part {
  const r = el.range;
  if (el.kind === 'text') return { from: r.start, to: r.end };
  if (el.kind === 'code') {
    const nl = src.indexOf('\n', r.start);
    const lastNl = src.lastIndexOf('\n', r.end - 1);
    if (nl < 0 || nl >= lastNl) {
      // One-line raw block: ```x```
      const m = /^`+[\w-]*\s?/.exec(src.slice(r.start, r.end));
      const ticks = /`+$/.exec(src.slice(r.start, r.end))![0].length;
      return { from: r.start + (m?.[0].length ?? 3), to: r.end - ticks };
    }
    return { from: nl + 1, to: lastNl };
  }
  const b = callParts(src, r.start).body;
  return b ?? { from: r.end, to: r.end };
}

/** Text shown in a field: the part's text with the indentation of its continuation lines taken off. */
export function dedent(src: string, p: Part): string {
  const text = src.slice(p.from, p.to);
  const lines = text.split('\n');
  if (lines.length === 1) return text.trim();
  // The first line may sit on the call's own line (`#span[..`); the rest share an indent.
  const rest = lines.slice(1).filter((l) => l.trim());
  const ind = rest.length ? Math.min(...rest.map((l) => /^[ \t]*/.exec(l)![0].length)) : 0;
  const out = [lines[0], ...lines.slice(1).map((l) => l.slice(Math.min(ind, /^[ \t]*/.exec(l)![0].length)))];
  return out.join('\n').replace(/^\s*\n/, '').replace(/\n\s*$/, '').replace(/^[ \t]+/, '');
}

/** Puts a field's text back: continuation lines get `indent`; a body that spanned lines keeps its own line breaks. */
function reindent(text: string, indent: string): string {
  return text
    .split('\n')
    .map((l, i) => (i && l ? indent + l : l))
    .join('\n');
}

/** The words of a text, span, code or notes element, set to `text` (as typed: Typst markup). */
export function setWords(src: string, el: Element, text: string): string {
  const p = bodyOf(src, el);
  const old = src.slice(p.from, p.to);
  if (el.kind === 'text') return splice(src, p, reindent(text, indentAt(src, p.from)));
  const ind = indentAt(src, el.range.start);
  if (el.kind === 'code' && old.includes('\n'))
    return splice(
      src,
      p,
      text
        .split('\n')
        .map((l) => (l ? ind + l : l))
        .join('\n'),
    );
  // A body written over lines stays over lines, one deeper than the call.
  if (old.includes('\n') || text.includes('\n')) return splice(src, p, `\n${ind}  ${reindent(text, ind + '  ')}\n${ind}`);
  return splice(src, p, text);
}

/** The words of an empty step: they go into its body on a line of their own. */
export function fillStep(src: string, state: Element, text: string): string {
  const p = bodyOf(src, state);
  const ind = indentAt(src, state.range.start);
  return splice(src, p, `\n${ind}  ${reindent(text, ind + '  ')}\n${ind}`);
}

const quote = (s: string) => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';

/** Where the look string of a call is, when it has one: the literal with its quotes. */
function lookLiteral(src: string, args: Part | null): Part | null {
  if (!args) return null;
  const inner = src.slice(args.from, args.to);
  const m = /(^|[(,\s])look\s*:\s*"/.exec(inner);
  if (!m) return null;
  const q = args.from + m.index + m[0].length - 1;
  return { from: q, to: skipString(src, q) };
}

/**
 * Sets the look of the call at `start` (`#talk`, `#chapter`, `#scene`, `#state`, `#span`); an empty look removes the
 * argument, and a call without arguments gets them.
 */
export function setLookAt(src: string, start: number, look: string): string {
  const { name, args } = callParts(src, start);
  const lit = lookLiteral(src, args);
  const v = look.trim();
  if (lit) {
    if (v) return splice(src, lit, quote(v));
    // Remove `look: "..."` with the comma and spacing that belong to it.
    const inner = src.slice(args!.from + 1, args!.to - 1);
    const parts = splitArgs(inner);
    const rest = parts.filter((a) => !/^\s*look\s*:/.test(a)).map((a) => a.trim()).filter(Boolean);
    return splice(src, args!, rest.length ? `(${rest.join(', ')})` : '');
  }
  if (!v) return src;
  if (!args) return splice(src, { from: name.to, to: name.to }, `(look: ${quote(v)})`);
  const inner = src.slice(args.from + 1, args.to - 1).trim();
  return splice(src, { from: args.from + 1, to: args.from + 1 }, inner ? `look: ${quote(v)}, ` : `look: ${quote(v)}`);
}

/** Top-level comma-separated arguments of an argument list's inner text. */
function splitArgs(inner: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i];
    if (c === '"') {
      const end = skipString(inner, i);
      cur += inner.slice(i, end);
      i = end - 1;
      continue;
    }
    if (c === '(' || c === '[') depth++;
    if (c === ')' || c === ']') depth--;
    if (c === ',' && depth === 0) {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

/** The talk's look: on its `#talk(...)`, which is added at the top when the source has none. */
export function setTalkLook(src: string, look: string): string {
  const m = /(^|\n)[ \t]*#talk\b/.exec(src);
  if (m) return setLookAt(src, m.index + m[0].indexOf('#'), look);
  if (!look.trim()) return src;
  return `#talk(look: ${quote(look.trim())})\n\n${src}`;
}

/** Where a call starts, its `#` included (the parser's range starts at its name). */
export const callStart = (src: string, at: number) => (src[at - 1] === '#' ? at - 1 : at);

/** Start of the line holding `at`. */
const lineStart = (src: string, at: number) => src.lastIndexOf('\n', at - 1) + 1;
/** End of the line holding `at`, past its newline. */
function lineEnd(src: string, at: number): number {
  const nl = src.indexOf('\n', at);
  return nl < 0 ? src.length : nl + 1;
}

/** The lines a scene takes: from its line's start to the end of its closing line (its label included). */
export function sceneBlock(src: string, s: Scene): Part {
  return { from: lineStart(src, s.range.start), to: lineEnd(src, s.range.end) };
}

const statesOf = (s: Scene) => s.elements.filter((e) => e.kind === 'state' && e.parent == null).sort((a, b) => a.range.start - b.range.start);

/** A new empty step after step `after` (0-based; -1 puts it first, past the end puts it last). Returns the source and the offset of its body. */
export function addStep(src: string, s: Scene, after: number): { src: string; at: number } {
  const states = statesOf(s);
  const ind = states.length ? indentAt(src, states[0].range.start) : indentAt(src, s.range.start) + '  ';
  const text = `${ind}#state[\n${ind}  \n${ind}]\n`;
  let at: number;
  if (!states.length) {
    // A scene without steps: the step goes before its notes, else before its closing bracket.
    const notes = s.elements.find((e) => e.kind === 'notes' && e.parent == null);
    const body = callParts(src, s.range.start).body!;
    at = notes ? lineStart(src, notes.range.start) : lineStart(src, body.to);
    if (at <= body.from) {
      const out = splice(src, { from: body.from, to: body.from }, `\n${text}`);
      return { src: out, at: body.from + 1 + text.indexOf('\n') + 1 + ind.length + 2 };
    }
  } else if (after < 0) at = lineStart(src, states[0].range.start);
  else at = lineEnd(src, states[Math.min(after, states.length - 1)].range.end);
  return { src: splice(src, { from: at, to: at }, text), at: at + text.indexOf('\n') + 1 + ind.length + 2 };
}

/** Removes an element (a step, a span) with the line it sits on when nothing else is on it. */
export function removeElement(src: string, el: Element): string {
  const start = callStart(src, el.range.start);
  const ls = lineStart(src, start);
  let end = el.range.end;
  // A label right after the element (`] <id>`) goes with it.
  const label = /^[ \t]*<[\w:.-]+>/.exec(src.slice(end));
  if (label) end += label[0].length;
  const le = lineEnd(src, end);
  const alone = !src.slice(ls, start).trim() && !src.slice(end, le).trim();
  return alone ? splice(src, { from: ls, to: le }, '') : splice(src, { from: start, to: end }, '');
}

/** A new scene with one empty step after scene `after` (or at the end of the talk when null). Returns the source and the offset of its step's body. */
export function addScene(src: string, doc: Document, after: string | null): { src: string; at: number } {
  const prev = after ? doc.scenes.find((s) => s.id === after) : doc.scenes[doc.scenes.length - 1];
  const ind = prev ? indentAt(src, prev.range.start) : '';
  const text = `${ind}#scene[\n${ind}  #state[\n${ind}    \n${ind}  ]\n${ind}]\n`;
  let at: number;
  let lead = '\n';
  if (prev) at = sceneBlock(src, prev).to;
  else {
    at = src.length;
    lead = src && !src.endsWith('\n') ? '\n\n' : src ? '\n' : '';
  }
  const out = splice(src, { from: at, to: at }, lead + text);
  const bodyLine = at + lead.length + text.indexOf('\n', text.indexOf('#state')) + 1;
  return { src: out, at: bodyLine + ind.length + 4 };
}

export function removeScene(src: string, s: Scene): string {
  const b = sceneBlock(src, s);
  // The blank line before it goes too, so scenes keep one blank line between them.
  const from = b.from > 1 && src.slice(b.from - 2, b.from) === '\n\n' ? b.from - 1 : b.from;
  return splice(src, { from, to: b.to }, '');
}

/** Moves scene `id` before scene `before` (or to the end of the talk when null). */
export function moveScene(src: string, doc: Document, id: string, before: string | null): string {
  const s = doc.scenes.find((x) => x.id === id);
  if (!s || id === before) return src;
  const b = sceneBlock(src, s);
  let block = src.slice(b.from, b.to);
  if (!block.endsWith('\n')) block += '\n';
  const target = before ? doc.scenes.find((x) => x.id === before) : null;
  const at = target ? sceneBlock(src, target).from : sceneBlock(src, doc.scenes[doc.scenes.length - 1]).to;
  if (at === b.from || at === b.to) return src;
  // Taken out first, the offset of what lies after it shifts by the block's length.
  const without = removeScene(src, s);
  const cut = src.length - without.length;
  const pos = at > b.from ? at - cut : at;
  return splice(without, { from: pos, to: pos }, target ? `${block}\n` : `\n${block}`);
}

/** Marks [from, to) of a text element's words as a span with `look`. Offsets are into the element's field text. */
export function markSpan(src: string, el: Element, from: number, to: number, look: string): string {
  const p = bodyOf(src, el);
  const field = dedent(src, p);
  const words = field.slice(from, to);
  const next = field.slice(0, from) + `#span(look: ${quote(look.trim())})[${words}]` + field.slice(to);
  return setWords(src, el, next);
}

/** The notes of a scene, set to `text`; a scene without notes gets them before its closing bracket. */
export function setNotes(src: string, s: Scene, text: string): string {
  const notes = s.elements.find((e) => e.kind === 'notes' && e.parent == null);
  if (notes) return text.trim() ? setWords(src, notes, text) : removeElement(src, notes);
  if (!text.trim()) return src;
  const body = callParts(src, s.range.start).body!;
  const ind = indentAt(src, s.range.start) + '  ';
  const at = lineStart(src, body.to);
  return splice(src, { from: at, to: at }, `${ind}#notes[${text}]\n`);
}

/** The look of a chapter. */
export const setChapterLook = (src: string, c: Chapter, look: string) => setLookAt(src, c.range.start, look);
