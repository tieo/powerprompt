// A player in the page: the stage, a step thumbnail or a neighbouring scene. Each is its own player instance on
// the talk's model and results; a still is paused on a settled frame of its step.
import { useEffect, useRef, useState } from 'react';
import { createPlayer, type Player, type SceneResult, type StateEvent } from '@powerprompt/player';
import type { Document } from '@powerprompt/syntax';
import { LIBS } from './libs';

/** How far into a step a still is taken: entrances have ended, counts have landed. */
export const SETTLED_MS = 4000;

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
  useEffect(() => {
    const f = first.current;
    if (!f.doc.scenes.length) return;
    const p = createPlayer(host.current!, {
      doc: f.doc,
      results: f.results,
      libs: LIBS,
      keys: false,
      playing: f.playing,
      start: f.start ?? undefined,
    });
    p.frame.tabIndex = -1;
    const off = p.on('state', (e) => onState.current?.(e));
    const offFault = p.on('fault', (e) => console.warn('scene code failed', e.scene, e.phase, e.message));
    let alive = true;
    p.ready.then(() => alive && setPlayer(p)).catch((e) => console.error('player did not start', e));
    return () => {
      alive = false;
      off();
      offFault();
      p.destroy();
      setPlayer(null);
    };
  }, [first.current.doc.scenes.length > 0]);
  return { host, player };
}

/** A paused frame of one scene and step, kept in step with the talk. */
export function Still({ doc, results, scene, step, width }: { doc: Document; results: Record<string, SceneResult>; scene: string; step: number; width: number }) {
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
    })().catch((e) => console.error('still failed', scene, step, e));
    return () => {
      cancelled = true;
    };
  }, [player, doc, results, scene, step]);
  return <div className="sc" ref={host} style={{ width, height: Math.round((width * 9) / 16) }} />;
}
