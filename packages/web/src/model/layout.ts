// The preview column, top to bottom: the stage as wide as the column allows (narrower only when the height cannot
// hold it and a minimal step strip), the step strip as large as its row allows, then the neighbouring scenes in what
// is left, with as many readable tiles as fit. Sizes come from the column's own box,
// never from its content.

export const GAP = 12;
const ARROWS = 2 * 30 + 2 * 10;
const RAIL_HEAD = 16 + 6;
const TILE_NAME = 20 + 4;
const TOOLBAR = 44;

export interface PreviewLayout {
  stage: number;
  thumb: number;
  tiles: number;
  tile: number;
}

/** `width` and `height`: the preview column's inner box; `steps`: the scene's step count; `others`: scenes besides it. */
export function previewLayout(width: number, height: number, steps: number, others: number): PreviewLayout {
  const P = Math.max(0, width);
  const H = Math.max(0, height - TOOLBAR);
  // The slide grows continuously with the available height. Adding a row must never shrink it.
  const fit = Math.floor(Math.min(P, H * 16 / 9));
  const minSlide = Math.min(fit, Math.max(320, Math.floor(fit * 0.6)));
  const byW = steps >= 2 ? Math.floor((P - ARROWS - (steps - 1) * 10) / steps) : 0;
  const strip = steps >= 2 ? GAP + 96 : 0;
  const row = others >= 2 ? GAP + RAIL_HEAD + Math.round(120 * 9 / 16) + TILE_NAME : 0;
  const stage = Math.max(minSlide, Math.min(P, Math.floor((H - strip - row) * 16 / 9)));
  let left = H - Math.round(stage * 9 / 16) - GAP;
  const room = left >= row + 30 ? left - row : left;
  const thumb = byW >= 48 && room >= 30 ? Math.min(byW, Math.floor(Math.min(room, 220) * 16 / 9)) : 0;
  if (thumb) left -= Math.max(30, Math.round(thumb * 9 / 16)) + GAP;
  // A wide, short pane may fit a single row only if its tiles stop growing with the pane.
  let best = { h: -1, tiles: Math.min(2, others), tile: Math.floor((P - 8) / 2) };
  for (let r = 1; r <= 3; r++)
    for (let c = 2; c <= 12 && r * c <= others; c++) {
      const full = Math.floor((P - (c - 1) * 8) / c);
      const tile = r === 1 ? Math.min(full, Math.floor((left - RAIL_HEAD - TILE_NAME) * 16 / 9)) : full;
      if (tile < 96) break;
      const h = RAIL_HEAD + r * (Math.round((tile * 9) / 16) + TILE_NAME) + (r - 1) * 8;
      if (h <= left && (h > best.h + 4 || (h === best.h && r * c > best.tiles))) best = { h, tiles: r * c, tile };
    }
  if (best.h < 0) best = { h: 0, tiles: 0, tile: 0 };
  return { stage, thumb, tiles: best.tiles, tile: best.tile };
}

/** The neighbouring scenes around the one on stage, centred on it where the talk allows. */
export function neighbours(order: string[], current: string, count: number): string[] {
  const k = order.indexOf(current);
  const a = Math.max(0, Math.min(order.length - count, k - Math.floor(count / 2)));
  return order.slice(a, a + count);
}
