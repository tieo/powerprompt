// Pixel statistics over PNG screenshots: masks from a shown/hidden pair, the
// dominant colour of a mask, the radial profile of a shape, and image difference.
import { PNG } from 'pngjs';

export const png = (buf) => PNG.sync.read(buf);

export function hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
const lum = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

// Pixels that change when the thing is hidden belong to it.
export function mask(shown, hidden, thr = 28) {
  const a = png(shown), b = png(hidden);
  const m = new Uint8Array(a.width * a.height);
  for (let i = 0; i < m.length; i++) {
    const k = i * 4;
    const d = Math.max(Math.abs(a.data[k] - b.data[k]), Math.abs(a.data[k + 1] - b.data[k + 1]), Math.abs(a.data[k + 2] - b.data[k + 2]));
    m[i] = d > thr ? 1 : 0;
  }
  return { m, w: a.width, h: a.height, shown: a, hidden: b };
}

// Colour of the masked pixels: saturation-weighted circular mean hue, mean saturation,
// mean lightness, and the lightness of what lies behind them.
export function colour({ m, shown, hidden }) {
  let n = 0, sx = 0, sy = 0, ws = 0, ss = 0, ls = 0, bl = 0;
  for (let i = 0; i < m.length; i++) {
    if (!m[i]) continue;
    const k = i * 4;
    const [h, s, l] = hsl(shown.data[k], shown.data[k + 1], shown.data[k + 2]);
    const w = s * (1 - Math.abs(2 * l - 1));
    sx += Math.cos((h * Math.PI) / 180) * w; sy += Math.sin((h * Math.PI) / 180) * w; ws += w;
    ss += s; ls += lum(shown.data[k], shown.data[k + 1], shown.data[k + 2]);
    bl += lum(hidden.data[k], hidden.data[k + 1], hidden.data[k + 2]);
    n++;
  }
  if (!n) return { pixels: 0 };
  let hue = (Math.atan2(sy, sx) * 180) / Math.PI;
  if (hue < 0) hue += 360;
  return { pixels: n, frac: n / m.length, hue: ws ? hue : null, chroma: ws / n, sat: ss / n, lum: ls / n, bgLum: bl / n };
}

// Radial profile of a mask around its centroid: how round it is (coefficient of
// variation of the outer radius), how many points it has (prominent peaks) and how
// deep its valleys are (min/max radius).
export function shapeStats(mk) {
  const { m, w, h } = mk;
  let cx = 0, cy = 0, n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) { cx += x; cy += y; n++; }
  if (n < 30) return { pixels: n };
  cx /= n; cy /= n;
  const B = 180, r = new Float64Array(B);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!m[y * w + x]) continue;
    const a = Math.atan2(y - cy, x - cx);
    const b = Math.floor(((a + Math.PI) / (2 * Math.PI)) * B) % B;
    const d = Math.hypot(x - cx, y - cy);
    if (d > r[b]) r[b] = d;
  }
  const sm = Array.from(r, (_, i) => (r[(i + B - 1) % B] + 2 * r[i] + r[(i + 1) % B]) / 4);
  const mean = sm.reduce((a, x) => a + x, 0) / B;
  const sdv = Math.sqrt(sm.reduce((a, x) => a + (x - mean) ** 2, 0) / B);
  const mx = Math.max(...sm), mn = Math.min(...sm);
  // A peak is a local maximum standing at least 8 % of the largest radius above the
  // lowest point on either side before a higher point.
  let peaks = 0;
  for (let i = 0; i < B; i++) {
    const v = sm[i];
    if (!(v >= sm[(i + B - 1) % B] && v > sm[(i + 1) % B])) continue;
    let lo1 = v, lo2 = v, ok1 = true, ok2 = true;
    for (let k = 1; k < B / 2; k++) { const u = sm[(i + k) % B]; if (u > v) { break; } lo1 = Math.min(lo1, u); }
    for (let k = 1; k < B / 2; k++) { const u = sm[(i - k + B) % B]; if (u > v) { break; } lo2 = Math.min(lo2, u); }
    if (v - Math.max(lo1, lo2) >= 0.08 * mx && ok1 && ok2) peaks++;
  }
  return { pixels: n, fill: n / (Math.PI * mx * mx), cv: sdv / mean, peaks, depth: mn / mx, radius: mx };
}

// Mean absolute difference (0..1) and share of pixels differing by more than 48/255.
export function diff(bufA, bufB) {
  const a = png(bufA), b = png(bufB);
  if (a.width !== b.width || a.height !== b.height) return { mean: 1, frac: 1, sizeMismatch: [a.width, a.height, b.width, b.height] };
  let s = 0, f = 0;
  const n = a.width * a.height;
  for (let i = 0; i < n; i++) {
    const k = i * 4;
    const d0 = Math.abs(a.data[k] - b.data[k]), d1 = Math.abs(a.data[k + 1] - b.data[k + 1]), d2 = Math.abs(a.data[k + 2] - b.data[k + 2]);
    s += (d0 + d1 + d2) / 3;
    if (Math.max(d0, d1, d2) > 48) f++;
  }
  return { mean: s / n / 255, frac: f / n };
}

// Share of pixels in a region of a screenshot whose hue lies in a range.
export function huePresence(buf, box, lo, hi, minSat = 0.35) {
  const a = png(buf);
  let n = 0, hit = 0;
  const x0 = Math.max(0, Math.floor(box.x)), y0 = Math.max(0, Math.floor(box.y));
  const x1 = Math.min(a.width, Math.ceil(box.x + box.w)), y1 = Math.min(a.height, Math.ceil(box.y + box.h));
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const k = (y * a.width + x) * 4;
    const [h, s, l] = hsl(a.data[k], a.data[k + 1], a.data[k + 2]);
    n++;
    if (s >= minSat && l > 0.15 && l < 0.9 && inHue(h, lo, hi)) hit++;
  }
  return { frac: n ? hit / n : 0, pixels: hit };
}

export const inHue = (h, lo, hi) => (h == null ? false : lo <= hi ? h >= lo && h <= hi : h >= lo || h <= hi);

// Mean colour of a rectangle of a PNG.
export function meanRGB(img, box) {
  let n = 0, r = 0, g = 0, b = 0;
  for (let y = Math.max(0, Math.floor(box.y)); y < Math.min(img.height, box.y + box.h); y++)
    for (let x = Math.max(0, Math.floor(box.x)); x < Math.min(img.width, box.x + box.w); x++) {
      const k = (y * img.width + x) * 4;
      r += img.data[k]; g += img.data[k + 1]; b += img.data[k + 2]; n++;
    }
  return n ? [r / n, g / n, b / n] : [0, 0, 0];
}
