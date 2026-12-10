// The preview column, top to bottom: the stage as wide as the column allows (narrower only when the height cannot
// hold it and a minimal step strip), the step strip as large as its row allows, then the neighbouring scenes in what
// is left, their tiles stretched to the full width so no band stays empty. Sizes come from the column's own box,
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
  const reserve = steps >= 2 ? 96 + GAP : 0;
  // One row of other scenes always stays on screen with the steps: the smallest row, tiles of at least 120 px.
  const cols = Math.max(1, Math.min(12, others, Math.floor((P + 8) / 128)));
  const rowMin = others ? RAIL_HEAD + Math.round((Math.floor((P - (cols - 1) * 8) / cols) * 9) / 16) + TILE_NAME : 0;
  const stage = Math.max(0, Math.floor(Math.min(P, ((H - reserve - rowMin - GAP) * 16) / 9)));
  let left = H - Math.round((stage * 9) / 16) - GAP;
  let thumb = 0;
  if (steps >= 2) {
    const byW = (P - ARROWS - (steps - 1) * 10) / steps;
    // At least 60 px tall where the height allows, never wider than the column holds (a narrow window drew the strip
    // past both edges of its pane).
    const th = Math.max(0, Math.min(Math.max(60, Math.min(left * 0.55, left - GAP - rowMin, 220)), (byW * 9) / 16));
    thumb = Math.floor((th * 16) / 9);
    left -= Math.round(th) + GAP;
  }
  // Rows times tiles per row that fill the most of the height left, tiles always spanning the full width.
  let best = { h: -1, tiles: Math.min(2, others), tile: Math.floor((P - 8) / 2) };
  for (let r = 1; r <= 3; r++)
    for (let c = 2; c <= 12 && r * c <= others; c++) {
      const tile = Math.floor((P - (c - 1) * 8) / c);
      const h = RAIL_HEAD + r * (Math.round((tile * 9) / 16) + TILE_NAME) + (r - 1) * 8;
      if (h <= left && h > best.h + 4) best = { h, tiles: r * c, tile };
    }
  if (best.h < 0) best = { h: 0, tiles: 0, tile: 0 };
  return { stage, thumb, tiles: best.tiles, tile: best.tile };
}

/** The neighbouring scenes around the one on stage, centred on it where the talk allows. */
export function neighbours(order: string[], current: string, count: number): string[] {
  const k = order.indexOf(current);
  const others = order.filter((s) => s !== current);
  const a = Math.max(0, Math.min(others.length - count, k - Math.floor(count / 2)));
  return others.slice(a, a + count);
}
