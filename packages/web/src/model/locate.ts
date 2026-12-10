// Where the cursor is in the talk: the scene and step the stage shows, and the source position of each scene and
// step, which the stage, the step thumbnails and the scene list move the cursor to.
import type { Document, Element, Range, Scene } from '@powerprompt/syntax';

export interface Spot {
  scene: string;
  /** 0-based player step; 0 for a scene without `#state`. */
  step: number;
}

const states = (s: Scene): Element[] =>
  s.elements.filter((e) => e.kind === 'state').sort((a, b) => a.range.start - b.range.start);

/** Where the line of a call starts: the indentation before `#scene` or `#state` belongs to it. */
const lineStart = (r: Range) => r.start - (r.col - 1);

/**
 * The scene holding the offset (with the rest of its closing line, given the source), else the next scene after it (a chapter header or a blank line belongs to what
 * follows), else the last scene; within it the last `#state` whose line starts at or before the offset.
 */
export function locate(doc: Document, offset: number, source?: string): Spot | null {
  const scenes = doc.scenes;
  if (!scenes.length) return null;
  // The rest of the scene's closing line (its label, as in `] <y2038>`) belongs to the scene.
  const end = (s: Scene) => {
    if (source == null) return s.range.end;
    const nl = source.indexOf('\n', s.range.end);
    return nl < 0 ? source.length : nl;
  };
  const scene =
    scenes.find((s) => offset >= lineStart(s.range) && offset <= end(s)) ??
    scenes.find((s) => lineStart(s.range) > offset) ??
    scenes[scenes.length - 1];
  let step = 0;
  states(scene).forEach((st, i) => {
    if (lineStart(st.range) <= offset) step = i;
  });
  return { scene: scene.id, step };
}

/** The offset the cursor moves to for a scene and step: the `#state` of that step, else the `#scene` itself. */
export function offsetOf(doc: Document, spot: Spot): number | null {
  const scene = doc.scenes.find((s) => s.id === spot.scene);
  if (!scene) return null;
  const st = states(scene)[spot.step];
  return st ? st.range.start : scene.range.start;
}

/** Step count as the player counts it: a scene without `#state` is one step. */
export const stepCount = (s: Scene): number => Math.max(1, s.states);

/** The spot one step on (or back), across scenes; null past either end of the talk. */
export function stepFrom(doc: Document, spot: Spot, by: 1 | -1): Spot | null {
  const i = doc.scenes.findIndex((s) => s.id === spot.scene);
  if (i < 0) return null;
  const step = spot.step + by;
  if (step >= 0 && step < stepCount(doc.scenes[i])) return { scene: spot.scene, step };
  const j = i + by;
  if (j < 0 || j >= doc.scenes.length) return null;
  return { scene: doc.scenes[j].id, step: by > 0 ? 0 : stepCount(doc.scenes[j]) - 1 };
}

export const sameSpot = (a: Spot | null, b: Spot | null) => a?.scene === b?.scene && a?.step === b?.step;

/** The scene's 1-based line range, for the gutter rail and the scrollbar marks. */
export function sceneLines(doc: Document, id: string): [number, number] | null {
  const s = doc.scenes.find((x) => x.id === id);
  return s ? [s.range.line, s.range.endLine] : null;
}
