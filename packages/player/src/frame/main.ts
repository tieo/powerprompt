// The frame's entry: keeps the browser's own clock for the player, hands the scene code the player's, and answers
// the host. Only messages from the parent window are taken.
import { CH, type FromFrame, type ToFrame } from '../protocol.js';
import type { Document } from '@powerprompt/syntax';
import type { PlayerOptions, SceneResult } from '../types.js';
import { FramePlayer } from './player.js';

const w = window;
const realNow = performance.now.bind(performance);
const realRaf = w.requestAnimationFrame.bind(w);
const realSetTimeout = w.setTimeout.bind(w);

const post = (m: FromFrame) => w.parent.postMessage(m, '*');

const player = new FramePlayer(
  w,
  { now: realNow, raf: realRaf, setTimeout: (fn, ms) => realSetTimeout(fn, ms) as unknown as number },
  {
    state: (data) => post({ ch: CH, event: 'state', data }),
    fault: (data) => post({ ch: CH, event: 'fault', data }),
    warning: (data) => post({ ch: CH, event: 'warning', data }),
  },
);

async function run(m: ToFrame): Promise<unknown> {
  switch (m.cmd) {
    case 'load':
      player.load(m.doc as Document, m.results as Record<string, SceneResult>, m.options as PlayerOptions);
      return player.position();
    case 'next':
    case 'prev':
    case 'first':
    case 'last':
      return player.input({ type: m.cmd }, 'api');
    case 'go':
      return player.input(
        { type: 'go', scene: typeof m.scene === 'number' ? m.scene : sceneIndex(m.scene), step: m.step },
        'api',
        // The host's input time on this frame's clock: both count from the same epoch at different origins.
        typeof m.at === 'number' ? Math.min(realNow(), m.at - performance.timeOrigin) : undefined,
      );
    case 'play':
      return player.play();
    case 'pause':
      return player.pause();
    case 'seek':
      return player.seek(m.t);
    case 'tick':
      return player.tick(m.ms);
    case 'still':
      return player.still(m.scene, m.step, m.t);
    case 'update':
      return player.update(m.doc as Document, m.results as Record<string, SceneResult> | undefined);
    case 'position':
      return player.position();
    case 'inspect':
      return player.inspect();
    case 'measure':
      return player.measure();
    case 'capture':
      return player.capture(m.scale);
    case 'checkDrawing':
      return player.checkDrawing(m.id);
    case 'key':
      player.hostKey(m.key);
      return null;
  }
}

let ids: string[] = [];
const sceneIndex = (id: string) => ids.indexOf(id);

w.addEventListener('message', async (ev) => {
  if (ev.source !== w.parent) return;
  const m = ev.data as ToFrame;
  if (!m || m.ch !== CH || typeof m.rid !== 'number') return;
  if (m.cmd === 'load' || m.cmd === 'update') ids = ((m.doc as Document).scenes ?? []).map((s) => s.id);
  try {
    const value = await run(m);
    post({ ch: CH, reply: m.rid, ok: true, value });
  } catch (e) {
    post({ ch: CH, reply: m.rid, ok: false, error: String((e as Error)?.stack ?? e) });
  }
});

post({ ch: CH, event: 'boot' });
