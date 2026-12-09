// Words as geometry: glyph cells, points and outlines of the exact words, rasterised with the font the word element
// has. The scene draws with these; the words themselves stay in the word element, so the player still holds them.

export interface GeometryOptions {
  /** CSS font shorthand; default the word element's computed font. */
  font?: string;
  /** Line height in px; default 1.2 times the font size. */
  lineHeight?: number;
  /** Grid size in px of cells, points and outlines. Default 4. */
  cell?: number;
}

export interface Glyph {
  ch: string;
  /** Letter index in the element, as `data-n` of its `.pp-ch`. */
  n: number;
  line: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Filled grid cells as [x, y] of their top left corner. */
  cells: [number, number][];
  /** Cell centres. */
  points: [number, number][];
  /** Outline of the filled cells as an SVG path. */
  path: string;
}

export interface Geometry {
  text: string[];
  font: string;
  cell: number;
  width: number;
  height: number;
  glyphs: Glyph[];
}

function fontSize(font: string): number {
  const m = /(\d+(?:\.\d+)?)px/.exec(font);
  return m ? Number(m[1]) : 16;
}

/** Outline of a set of cells: every cell side that borders an empty cell, chained into closed loops. */
function outline(cells: Set<string>, cell: number): string {
  const edges = new Map<string, string[]>();
  const add = (a: [number, number], b: [number, number]) => {
    const k = `${a[0]},${a[1]}`;
    (edges.get(k) ?? edges.set(k, []).get(k)!).push(`${b[0]},${b[1]}`);
  };
  for (const c of cells) {
    const [x, y] = c.split(',').map(Number);
    if (!cells.has(`${x},${y - 1}`)) add([x, y], [x + 1, y]);
    if (!cells.has(`${x + 1},${y}`)) add([x + 1, y], [x + 1, y + 1]);
    if (!cells.has(`${x},${y + 1}`)) add([x + 1, y + 1], [x, y + 1]);
    if (!cells.has(`${x - 1},${y}`)) add([x, y + 1], [x, y]);
  }
  let d = '';
  for (const start of [...edges.keys()].sort()) {
    while (edges.get(start)?.length) {
      let at = start;
      const pts: string[] = [];
      for (;;) {
        const nexts = edges.get(at);
        if (!nexts || !nexts.length) break;
        const nx = nexts.shift()!;
        pts.push(at);
        at = nx;
        if (at === start) break;
      }
      d += pts.map((p, i) => {
        const [x, y] = p.split(',').map(Number);
        return `${i ? 'L' : 'M'}${x * cell} ${y * cell}`;
      }).join('') + 'Z';
    }
  }
  return d;
}

/** Rasterises lines of text and cuts the result into glyphs. */
export function geometryOf(doc: globalThis.Document, lines: string[], font: string, opts: GeometryOptions = {}): Geometry {
  const cell = Math.max(1, opts.cell ?? 4);
  const size = fontSize(font);
  const lh = opts.lineHeight ?? Math.round(size * 1.2);
  const canvas = doc.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.font = font;
  const width = Math.ceil(Math.max(1, ...lines.map((l) => ctx.measureText(l).width)) + size);
  const height = Math.ceil(lh * lines.length + size * 0.5);
  canvas.width = width;
  canvas.height = height;
  ctx.font = font;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#000';
  const ascent = ctx.measureText('Hg').fontBoundingBoxAscent || size * 0.8;
  const glyphs: Glyph[] = [];
  let n = 0;
  lines.forEach((line, li) => {
    const base = li * lh + (lh - size) / 2 + ascent;
    const chars = Array.from(line);
    let prefix = '';
    const xs: number[] = [];
    for (const ch of chars) {
      xs.push(ctx.measureText(prefix).width);
      prefix += ch;
    }
    xs.push(ctx.measureText(prefix).width);
    ctx.fillText(line, 0, base);
    chars.forEach((ch, i) => {
      if (ch === ' ') return;
      glyphs.push({ ch, n: n + i, line: li, x: xs[i], y: li * lh, w: xs[i + 1] - xs[i], h: lh, cells: [], points: [], path: '' });
    });
    n += chars.length;
  });
  const img = ctx.getImageData(0, 0, width, height).data;
  for (const g of glyphs) {
    const set = new Set<string>();
    const x0 = Math.floor(g.x / cell);
    // Glyphs overhang their advance (italics, kerning), so each takes the cells whose centre lies in its advance.
    const x1 = Math.ceil((g.x + g.w) / cell);
    const y0 = Math.floor(g.y / cell);
    const y1 = Math.ceil((g.y + g.h) / cell);
    for (let cy = y0; cy < y1; cy++)
      for (let cx = x0; cx < x1; cx++) {
        const mid = (cx + 0.5) * cell;
        if (mid < g.x || mid >= g.x + g.w) continue;
        let ink = 0;
        let px = 0;
        for (let y = cy * cell; y < (cy + 1) * cell && y < height; y++)
          for (let x = cx * cell; x < (cx + 1) * cell && x < width; x++) {
            ink += img[(y * width + x) * 4 + 3];
            px++;
          }
        if (px && ink / px >= 96) {
          set.add(`${cx},${cy}`);
          g.cells.push([cx * cell, cy * cell]);
          g.points.push([(cx + 0.5) * cell, (cy + 0.5) * cell]);
        }
      }
    g.path = outline(set, cell);
  }
  return { text: lines, font, cell, width, height, glyphs };
}

/** Binary ink mask of an image, alpha above half and not the background colour of its corner. */
export function inkMask(data: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const m = new Uint8Array(w * h);
  const bg = [data[0], data[1], data[2], data[3]];
  for (let i = 0; i < w * h; i++) {
    const a = data[i * 4 + 3];
    const d = Math.abs(data[i * 4] - bg[0]) + Math.abs(data[i * 4 + 1] - bg[1]) + Math.abs(data[i * 4 + 2] - bg[2]) + Math.abs(a - bg[3]);
    m[i] = a > 127 && d > 96 ? 1 : 0;
  }
  return m;
}

export function bbox(m: Uint8Array, w: number, h: number) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (m[y * w + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

/** Resamples the ink inside a box to a gw by gh grid of coverage fractions. */
export function resample(m: Uint8Array, w: number, b: { x0: number; y0: number; x1: number; y1: number }, gw: number, gh: number) {
  const out = new Float32Array(gw * gh);
  const bw = b.x1 - b.x0;
  const bh = b.y1 - b.y0;
  for (let gy = 0; gy < gh; gy++)
    for (let gx = 0; gx < gw; gx++) {
      const sx0 = b.x0 + Math.floor((gx * bw) / gw), sx1 = b.x0 + Math.max(Math.floor(((gx + 1) * bw) / gw), Math.floor((gx * bw) / gw) + 1);
      const sy0 = b.y0 + Math.floor((gy * bh) / gh), sy1 = b.y0 + Math.max(Math.floor(((gy + 1) * bh) / gh), Math.floor((gy * bh) / gh) + 1);
      let s = 0, n = 0;
      for (let y = sy0; y < sy1; y++) for (let x = sx0; x < sx1; x++) { s += m[y * w + x]; n++; }
      out[gy * gw + gx] = n ? s / n : 0;
    }
  return out;
}

const CANDIDATES = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789äöüÄÖÜß.,:;!?%€$&+()/');

export interface ReadGlyph {
  ch: string;
  /** The letter the drawing shows best at this place. */
  read: string;
  /** Overlap of the drawing with the expected letter, 0 to 1. */
  overlap: number;
  /** Overlap with the expected letter minus the best overlap with any other letter; below 0 another letter fits better. */
  margin: number;
}

/**
 * Reads the words back from a drawing: the drawing's ink is laid on the exact words' ink box, and at each letter's
 * place it is compared with every candidate letter set at that place in the same font. A letter passes when the
 * expected one fits at least as well as any other (within `tie`) and overlaps by `min` or more.
 */
export function readBack(
  doc: globalThis.Document,
  lines: string[],
  font: string,
  drawing: { mask: Uint8Array; w: number; h: number },
  opts: { lineHeight?: number; min?: number; tie?: number } = {},
) {
  const min = opts.min ?? 0.5;
  const tie = opts.tie ?? 0.02;
  const size = fontSize(font);
  const lh = opts.lineHeight ?? Math.round(size * 1.2);
  const pad = Math.ceil(size * 0.25);
  const c = doc.createElement('canvas');
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.font = font;
  const W = Math.ceil(Math.max(1, ...lines.map((l) => x.measureText(l).width)) + 2 * pad);
  const H = Math.ceil(lh * lines.length + size * 0.5);
  const ascent = x.measureText('Hg').fontBoundingBoxAscent || size * 0.8;
  const base = (li: number) => li * lh + (lh - size) / 2 + ascent;
  const maskOf = (cw: number, ch: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
    c.width = cw;
    c.height = ch;
    x.font = font;
    x.fillStyle = '#000';
    x.textBaseline = 'alphabetic';
    draw(x);
    const d = x.getImageData(0, 0, cw, ch).data;
    const m = new Uint8Array(cw * ch);
    for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 127 ? 1 : 0;
    return m;
  };
  // The exact words and where each letter sits.
  const glyphs: { ch: string; line: number; i: number; x: number; w: number }[] = [];
  lines.forEach((line, li) => {
    const chars = Array.from(line);
    let prefix = '';
    chars.forEach((ch, i) => {
      const x0 = x.measureText(prefix).width;
      prefix += ch;
      if (ch.trim()) glyphs.push({ ch, line: li, i, x: pad + x0, w: x.measureText(prefix).width - x0 });
    });
  });
  const ref = maskOf(W, H, (ctx) => lines.forEach((l, li) => ctx.fillText(l, pad, base(li))));
  const rb = bbox(ref, W, H);
  const db = bbox(drawing.mask, drawing.w, drawing.h);
  const none = { read: '', glyphs: glyphs.map((g) => ({ ch: g.ch, read: '', overlap: 0, margin: -1 })), score: 0, pass: false };
  if (!rb) return { ...none, reason: 'no words' };
  if (!db) return { ...none, reason: 'nothing drawn' };
  const gh = 48;
  const bw = rb.x1 - rb.x0;
  const bh = rb.y1 - rb.y0;
  const gw = Math.max(8, Math.round((gh * bw) / bh));
  const D = resample(drawing.mask, drawing.w, db, gw, gh);
  // Each candidate letter once per line, drawn alone at x = pad.
  const templates = new Map<string, { m: Uint8Array; w: number }>();
  const template = (ch: string, li: number) => {
    const k = `${li}:${ch}`;
    let t = templates.get(k);
    if (!t) {
      const w = Math.ceil(x.measureText(ch).width + 2 * pad);
      t = { m: maskOf(w, H, (ctx) => ctx.fillText(ch, pad, base(li))), w };
      templates.set(k, t);
    }
    return t;
  };
  const toPx = (g: number, n: number, from: number, len: number) => from + (g * len) / n;
  // The words with one letter left out, so a candidate is judged in place with its real neighbours around it.
  const without = (g: (typeof glyphs)[number]) =>
    maskOf(W, H, (ctx) =>
      lines.forEach((l, li) => {
        if (li !== g.line) return void ctx.fillText(l, pad, base(li));
        const chars = Array.from(l);
        ctx.fillText(chars.slice(0, g.i).join(''), pad, base(li));
        ctx.fillText(chars.slice(g.i + 1).join(''), g.x + g.w, base(li));
      }),
    );
  const out = glyphs.map((g) => {
    const rest = without(g);
    const left = g.x - pad;
    const c0 = Math.max(0, Math.floor(((left - rb.x0) / bw) * gw));
    const c1 = Math.min(gw, Math.ceil(((g.x + g.w + pad - rb.x0) / bw) * gw));
    const overlap = (ch: string) => {
      const t = template(ch, g.line);
      let inter = 0, uni = 0;
      for (let gy = 0; gy < gh; gy++) {
        const py0 = Math.floor(toPx(gy, gh, rb.y0, bh)), py1 = Math.max(py0 + 1, Math.floor(toPx(gy + 1, gh, rb.y0, bh)));
        for (let gx = c0; gx < c1; gx++) {
          const px0 = Math.floor(toPx(gx, gw, rb.x0, bw) - left), px1 = Math.max(px0 + 1, Math.floor(toPx(gx + 1, gw, rb.x0, bw) - left));
          let s = 0, n = 0;
          for (let py = py0; py < py1 && py < H; py++)
            for (let px = px0; px < px1; px++) {
              n++;
              const rx = Math.floor(px + left);
              if ((px >= 0 && px < t.w && t.m[py * t.w + px]) || (rx >= 0 && rx < W && rest[py * W + rx])) s++;
            }
          const tv = n && s / n > 0.5 ? 1 : 0;
          const dv = D[gy * gw + gx] > 0.5 ? 1 : 0;
          inter += tv & dv;
          uni += tv | dv;
        }
      }
      return uni ? inter / uni : 0;
    };
    const own = overlap(g.ch);
    let best = g.ch;
    let other = 0;
    for (const ch of new Set([...CANDIDATES, ...glyphs.map((x) => x.ch)])) {
      if (ch === g.ch) continue;
      const o = overlap(ch);
      if (o > other) other = o;
      if (o > own && o > overlap(best)) best = ch;
    }
    return { ch: g.ch, read: best, overlap: own, margin: own - other };
  });
  const pass = out.every((g) => g.overlap >= min && g.margin >= -tie);
  return { read: out.map((g) => g.read).join(''), glyphs: out, score: out.reduce((s, g) => s + g.overlap, 0) / Math.max(1, out.length), pass };
}
