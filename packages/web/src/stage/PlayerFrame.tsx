// A player in the page: the stage, a step thumbnail or a neighbouring scene. Each is its own player instance on
// the talk's model and results; a still is paused on a settled frame of its step.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPlayer, type Player, type SceneResult, type StateEvent } from '@powerprompt/player';
import type { Document } from '@powerprompt/syntax';
import { LIBS } from './libs';
import { reporter } from '../report/report';

/** Every player on the page by its host element, so Report a problem can picture the one on stage. */
export const players = new Map<HTMLElement, Player>();

/** The player's frame, served beside the page (vite.config.ts), relative so any base path works. A host that cannot
 *  serve it as a page of its own sets it with `setFrameUrl` before anything plays: VS Code's webview loads no frame
 *  from its resources (a frame's navigation does not pass its resource loader), so there it is undefined, srcdoc. */
export let FRAME_URL: string | undefined = './player-frame.html';
export const setFrameUrl = (url: string | undefined) => {
  FRAME_URL = url;
};

/** How far into a step a still is taken: entrances have ended, counts have landed. */
export const SETTLED_MS = 4000;

/** How long the stage's move to another scene takes. */
export const MOVE_MS = 700;

/** When thumbnails follow a move: after the stage's move has played. Building their players shares the main
 *  thread with the stage's frame (browsers keep sandboxed frames of one site in process), so building them at once
 *  held the move's first frames back by 100 to 250 ms. */
export const THUMBS_AFTER_MS = MOVE_MS + 100;

export function usePlayer(
  doc: Document,
  results: Record<string, SceneResult>,
  start: { scene: string; step: number } | null,
  opts: { playing: boolean; onState?: (e: StateEvent) => void },
) {
  const host = useRef<HTMLDivElement>(null);
  const [player, setPlayer] = useState<Player | null>(null);
  const onState = useRef(opts.onState);
  onState.current = opts.onState;
  // One player for the life of the element; later models and spots go through update and go.
  const first = useRef({ doc, results, start, playing: opts.playing });
  // Dispose pending loads before React detaches the iframe and its contentWindow disappears.
  useLayoutEffect(() => {
    const f = first.current;
    if (!f.doc.scenes.length) return;
    const el = host.current!;
    const p = createPlayer(el, {
      doc: f.doc,
      results: f.results,
      libs: libsFor(f.results),
      keys: false,
      playing: f.playing,
      moveMs: MOVE_MS,
      start: f.start ?? undefined,
      frameUrl: FRAME_URL,
    });
    p.frame.tabIndex = -1;
    const off = p.on('state', (e) => onState.current?.(e));
    const offFault = p.on('fault', (e) => {
      console.warn('scene code failed', e.scene, e.phase, e.message);
      // Every player on the page runs the same scene code: one event per fault, not one per thumbnail.
      reporter.once(`fault:${e.scene}:${e.phase}:${e.message}`, {
        kind: 'player',
        message: `scene code failed: ${e.message}`.slice(0, 300),
        fingerprint: ['player', 'fault', e.scene, e.phase],
        tags: { fault: e.phase, scene: e.scene },
        data: { fault: { scene: e.scene, phase: e.phase, message: e.message } },
      });
    });
    let alive = true;
    players.set(el, p);
    // A player destroyed before it started (its element went first) was not meant to start.
    p.ready.then(() => alive && setPlayer(p)).catch((e) => alive && console.error('player did not start', e));
    return () => {
      alive = false;
      players.delete(el);
      off();
      offFault();
      p.destroy();
      setPlayer(null);
    };
  }, [first.current.doc.scenes.length > 0]);
  return { host, player };
}

/** Only the libraries the results name: each is evaluated in every frame that receives it. */
export function libsFor(results: Record<string, SceneResult>): Record<string, string> {
  const names = new Set(Object.values(results).flatMap((r) => r?.libs ?? []));
  // Flip comes with gsap.
  if (names.has('gsap')) names.add('Flip');
  return Object.fromEntries(Object.entries(LIBS).filter(([k]) => names.has(k)));
}

/** A paused frame of one scene and step, kept in step with the talk. */
export function Still({ doc, results: all, scene, step, width }: { doc: Document; results: Record<string, SceneResult>; scene: string; step: number; width: number }) {
  // Only its own scene's result: a still neither carries nor refreshes for the others.
  const own = all[scene];
  const results = useMemo(() => (own ? { [scene]: own } : {}), [scene, own]);
  const { host, player } = usePlayer(doc, results, { scene, step }, { playing: false });
  const shown = useRef<string>('');
  // The model the player was made with; later ones go in through update.
  const docRef = useRef(doc);
  const resRef = useRef(results);
  useEffect(() => {
    if (!player) return;
    let cancelled = false;
    (async () => {
      if (docRef.current !== doc || resRef.current !== results) {
        docRef.current = doc;
        resRef.current = results;
        await player.update(doc, results);
        shown.current = '';
      }
      const key = `${scene}|${step}`;
      if (!cancelled && shown.current !== key && doc.scenes.some((s) => s.id === scene)) {
        shown.current = key;
        await player.still(scene, step, SETTLED_MS);
      }
      // A still whose element went away was cancelled with its player, which is no failure.
    })().catch((e) => !cancelled && console.error('still failed', scene, step, e));
    return () => {
      cancelled = true;
    };
  }, [player, doc, results, scene, step]);
  return <div className="sc" ref={host} style={{ width, height: Math.round((width * 9) / 16) }} />;
}
