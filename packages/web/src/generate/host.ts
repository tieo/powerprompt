// The tools a redesign agent uses in this client: rendering a candidate with the real words in a player of its own,
// step by step, measured and pictured; and running a script in a worker with no network, for at most 2 s.
import { createPlayer, type SceneResult } from '@powerprompt/player';
import type { Document } from '@powerprompt/syntax';
import { stepCount } from '../model/locate';
import { LIBS } from '../stage/libs';
import { FRAME_URL, SETTLED_MS } from '../stage/PlayerFrame';
import type { Compute, RenderedStep, RenderHost } from './agent';
import type { Problem } from '../fixtures/states';

/** Renders on a full-size stage kept in the page (a frame outside the viewport stops painting) but invisible. */
export function browserHost(doc: () => Document): RenderHost {
  return {
    async render(scene: string, result: SceneResult, signal: AbortSignal): Promise<RenderedStep[]> {
      const d = doc();
      const sc = d.scenes.find((s) => s.id === scene);
      if (!sc) throw new Error(`no scene ${scene}`);
      const box = document.createElement('div');
      box.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:720px;opacity:0;pointer-events:none;z-index:-1';
      box.setAttribute('aria-hidden', 'true');
      document.body.append(box);
      const p = createPlayer(box, { doc: d, results: { [scene]: result }, libs: LIBS, keys: false, playing: false, start: { scene, step: 0 }, frameUrl: FRAME_URL });
      const stop = () => p.destroy();
      signal.addEventListener('abort', stop);
      try {
        await p.ready;
        const out: RenderedStep[] = [];
        for (let k = 0; k < stepCount(sc); k++) {
          if (signal.aborted) throw signal.reason;
          await p.still(scene, k, SETTLED_MS);
          const m = await p.measure();
          out.push({ words: m.words, faults: m.faults, image: await p.capture(0.5) });
        }
        return out;
      } finally {
        signal.removeEventListener('abort', stop);
        p.destroy();
        box.remove();
      }
    },
  };
}

const WORKER = `self.onmessage = (e) => {
  for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB', 'caches']) try { self[k] = undefined; } catch {}
  let out;
  try { out = { result: new Function(e.data)() }; } catch (err) { out = { error: String(err && err.message || err) }; }
  try { postMessage(out); } catch (err) { postMessage({ error: 'the value cannot be sent back: ' + err.message }); }
};`;

/** A script body run in a fresh worker; its return value, or its error, within the limit. */
export const browserCompute =
  (limitMs = 2000): Compute =>
  (code, signal) =>
    new Promise((resolve, reject) => {
      const url = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }));
      const w = new Worker(url);
      const end = () => {
        clearTimeout(t);
        w.terminate();
        URL.revokeObjectURL(url);
        signal.removeEventListener('abort', abort);
      };
      const abort = () => {
        end();
        reject(signal.reason);
      };
      const t = setTimeout(() => {
        end();
        reject(new Error(`stopped after ${limitMs / 1000} s`));
      }, limitMs);
      signal.addEventListener('abort', abort);
      w.onmessage = (e) => {
        end();
        if (e.data.error) reject(new Error(e.data.error));
        else resolve(e.data.result);
      };
      w.onerror = (e) => {
        end();
        reject(new Error(e.message));
      };
      w.postMessage(code);
    });

/** Whether the element with this id shows at the step (1-based): in every step, or in this one. */
const belongs = (sc: Document['scenes'][number], id: string, step: number) => sc.elements.some((e) => e.id === id && (e.state == null || e.state === step) && e.kind !== 'state') || sc.elements.some((e) => e.id === id && e.kind === 'state' && e.state === step);

/** What the checks find on a scene's stage, step by step: text cut off by an edge, words that should show and do not. */
export async function checkScene(d: Document, results: Record<string, SceneResult>, scene: string, signal: AbortSignal): Promise<Problem[]> {
  const sc = d.scenes.find((s) => s.id === scene);
  if (!sc || !results[scene]) return [];
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:720px;opacity:0;pointer-events:none;z-index:-1';
  box.setAttribute('aria-hidden', 'true');
  document.body.append(box);
  const p = createPlayer(box, { doc: d, results: { [scene]: results[scene] }, libs: LIBS, keys: false, playing: false, start: { scene, step: 0 }, frameUrl: FRAME_URL });
  const stop = () => p.destroy();
  signal.addEventListener('abort', stop);
  try {
    await p.ready;
    const out: Problem[] = [];
    for (let k = 0; k < stepCount(sc); k++) {
      if (signal.aborted) throw signal.reason;
      await p.still(scene, k, SETTLED_MS);
      const m = await p.measure();
      for (const w of m.words) {
        const known = sc.elements.some((e) => e.id === w.id);
        const element = known ? { element: w.id } : {};
        if (w.shown && w.cut > 0) out.push({ id: `${scene}/${k}/${w.id}/cut`, scene, step: k, kind: 'cut', title: 'Cut off', ...element, rect: w.box, letters: { text: w.id, shown: Math.max(0, w.letters - w.cut) } });
        else if (!w.shown && w.letters > 0 && belongs(sc, w.id, k + 1)) out.push({ id: `${scene}/${k}/${w.id}/missing`, scene, step: k, kind: 'missing', title: 'Not shown', ...element, rect: w.box });
      }
    }
    return out;
  } finally {
    signal.removeEventListener('abort', stop);
    p.destroy();
    box.remove();
  }
}
