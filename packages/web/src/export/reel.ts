// The reel of a talk: every step of every selected scene as a picture of the stage, with its words, its look and the
// scene's notes. The outputs (documentation page, PDF, PowerPoint, Confluence) are written from it.
import { createPlayer } from '@powerprompt/player';
import type { Document, Scene } from '@powerprompt/syntax';
import type { SceneResult } from '@powerprompt/player';
import { FRAME_URL, MOVE_MS, SETTLED_MS, libsFor } from '../stage/PlayerFrame';

export interface ReelStep {
  /** 1-based. */
  n: number;
  look: string | null;
  /** The step's words as shown, one entry per line. */
  words: string[];
  /** The stage as a JPEG, base64 without the data-URL head. */
  jpeg: string;
}
export interface ReelScene {
  id: string;
  look: string | null;
  notes: string | null;
  steps: ReelStep[];
}
export interface Reel {
  name: string;
  lang: string | null;
  look: string | null;
  scenes: ReelScene[];
  width: number;
  height: number;
}

export const REEL_SCALE = 0.75;
export const REEL_SIZE = { width: Math.round(1280 * REEL_SCALE), height: Math.round(720 * REEL_SCALE) };

const stateOf = (s: Scene, n: number) => s.elements.find((e) => e.kind === 'state' && e.parent == null && e.state === n) ?? null;

/** The words of step n: the step's own, else those of its children, else the scene's loose words. */
export function stepWords(s: Scene, n: number): string[] {
  const own = (e: { words: { plain: string } | null } | null) => (e?.words?.plain ? e.words.plain.split('\n').filter((l) => l.trim()) : []);
  const st = stateOf(s, n);
  const kids = s.elements.filter((e) => e.kind !== 'notes' && e.kind !== 'state' && e.words && (st ? e.state === n && e.parent === st.id : e.state == null || e.state === n));
  const lines = [...own(st), ...kids.flatMap(own)];
  if (!lines.length && s.words) return s.words.plain.split('\n').filter((l) => l.trim());
  return lines;
}

const notesOf = (s: Scene) => s.elements.find((e) => e.kind === 'notes' && e.parent == null)?.words?.plain ?? null;

const b64 = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(',') + 1);

/**
 * Draws each step of the scenes on a stage of its own, off screen, and reads its picture. `onStep` reports progress;
 * `signal` stops it between steps.
 */
export async function captureReel(
  name: string,
  doc: Document,
  results: Record<string, SceneResult>,
  scenes: string[],
  opts: { onStep?: (done: number, total: number) => void; signal?: AbortSignal } = {},
): Promise<Reel> {
  const chosen = doc.scenes.filter((s) => scenes.includes(s.id));
  const total = chosen.reduce((n, s) => n + Math.max(1, s.states), 0);
  const host = document.createElement('div');
  // In the viewport, not off it: a frame from another origin that is scrolled out of view stops painting and its clock stops.
  host.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:720px;overflow:hidden;pointer-events:none;opacity:0.01;z-index:-1';
  host.setAttribute('aria-hidden', 'true');
  document.body.append(host);
  const first = chosen[0];
  const player = createPlayer(host, { doc, results, libs: libsFor(results), keys: false, playing: false, moveMs: MOVE_MS, start: first ? { scene: first.id, step: 0 } : undefined, frameUrl: FRAME_URL });
  try {
    await player.ready;
    const out: ReelScene[] = [];
    let done = 0;
    for (const s of chosen) {
      const steps: ReelStep[] = [];
      for (let i = 0; i < Math.max(1, s.states); i++) {
        if (opts.signal?.aborted) throw new DOMException('export cancelled', 'AbortError');
        await player.still(s.id, i, SETTLED_MS);
        steps.push({ n: i + 1, look: stateOf(s, i + 1)?.look ?? null, words: stepWords(s, i + 1), jpeg: b64(await player.capture(REEL_SCALE)) });
        opts.onStep?.(++done, total);
      }
      out.push({ id: s.label ?? s.id, look: s.look, notes: notesOf(s), steps });
    }
    return { name, lang: doc.lang, look: doc.look, scenes: out, ...REEL_SIZE };
  } finally {
    player.destroy();
    host.remove();
  }
}
