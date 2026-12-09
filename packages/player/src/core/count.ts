// Counting numbers up (anim=counting): every number in an element's words runs from `from` to its own value over
// the counter's duration, written in the number's own format, and is the source's exact text once the count ends.
import type { Line } from './lines.js';

export type Ease = 'linear' | 'out' | 'inOut' | ((p: number) => number);

export interface CountOptions {
  /** Where every number starts. Default 0. */
  from?: number;
  /** ms the count runs. Default 1500; it always ends by the end of its state. */
  duration?: number;
  /** ms into the state the count starts. Default 0. */
  delay?: number;
  /** Default `out` (cubic). */
  ease?: Ease;
  /** Count only the n-th number (0-based) of the words; the others stay as they are. */
  only?: number;
  /** The step (0-based) the count belongs to. Default the step the call is made in. */
  step?: number;
}

const EASES: Record<string, (p: number) => number> = {
  linear: (p) => p,
  out: (p) => 1 - Math.pow(1 - p, 3),
  inOut: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
};

/** Progress 0 to 1 at t ms into a state lasting `stateMs`; the count is squeezed to end with the state. */
export function countProgress(o: CountOptions, t: number, stateMs: number): number {
  const delay = Math.min(Math.max(0, o.delay ?? 0), stateMs);
  const dur = Math.max(0, Math.min(o.duration ?? 1500, stateMs - delay));
  if (t >= delay + dur) return 1;
  if (t <= delay) return 0;
  const p = (t - delay) / dur;
  const e = typeof o.ease === 'function' ? o.ease : EASES[o.ease ?? 'out'] ?? EASES.out;
  const v = Number(e(p));
  return Number.isFinite(v) ? v : p;
}

// A number: digits grouped in threes by one separator, or plain digits, either with a decimal part.
const NUMBER = /\d{1,3}(?:([,.'\u00a0\u2009\u202f ])\d{3})+(?:([.,])(\d+))?|\d+(?:([.,])(\d+))?/g;

interface Format {
  group: string | null;
  dec: string | null;
  decimals: number;
  value: number;
}

function parse(m: RegExpMatchArray): Format {
  const group = m[1] ?? null;
  const dec = m[2] ?? m[4] ?? null;
  const frac = m[3] ?? m[5] ?? '';
  // A grouped number whose decimal mark equals its group mark is no decimal: "1,000,5" never occurs.
  let int = m[0];
  if (dec) int = int.slice(0, int.length - frac.length - 1);
  if (group) int = int.split(group).join('');
  return { group, dec, decimals: frac.length, value: Number(`${int}.${frac || '0'}`) };
}

function format(v: number, f: Format): string {
  const fixed = Math.abs(v).toFixed(f.decimals);
  let [int, frac] = fixed.split('.');
  if (f.group) int = int.replace(/\B(?=(\d{3})+(?!\d))/g, f.group);
  return (v < 0 ? '-' : '') + int + (frac != null && f.dec ? f.dec + frac : '');
}

/** The text with its numbers at progress p; at p = 1 exactly the text it was given. */
export function countText(text: string, p: number, o: CountOptions, index = { n: 0 }): string {
  if (p >= 1) {
    // Still advance the index so `only` counts numbers across runs.
    for (const _ of text.matchAll(NUMBER)) index.n++;
    return text;
  }
  const from = o.from ?? 0;
  let out = '';
  let at = 0;
  for (const m of text.matchAll(NUMBER)) {
    const i = index.n++;
    out += text.slice(at, m.index);
    at = m.index! + m[0].length;
    if (o.only != null && o.only !== i) out += m[0];
    else {
      const f = parse(m);
      out += format(from + (f.value - from) * p, f);
    }
  }
  return out + text.slice(at);
}

/** Lines with every run's numbers at progress p. */
export function countLines(lines: Line[], p: number, o: CountOptions): Line[] {
  const index = { n: 0 };
  return lines.map((l) => ({ ...l, runs: l.runs.map((r) => ({ ...r, text: countText(r.text, p, o, index) })) }));
}
