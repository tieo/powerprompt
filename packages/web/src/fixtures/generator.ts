// A stand-in generator for the playground and the browser tests: it answers after a set time with the scene's
// current result (or a given failure), so waiting, running, restarting, failing and finishing run through the real
// code path before a model is wired in.
import type { Generated, GenerateRequest, Generator } from '../model/generate';

export function fakeGenerator(o: { ms?: number; fail?: string; costUsd?: number } = {}): Generator {
  const ms = o.ms ?? 10_000;
  return {
    run(req: GenerateRequest, signal: AbortSignal): Promise<Generated> {
      return new Promise((resolve, reject) => {
        const t = setTimeout(() => {
          if (o.fail) reject(new Error(o.fail));
          else resolve({ result: req.current ?? { html: '' }, costUsd: o.costUsd ?? 0.003, ms, model: req.model });
        }, ms);
        signal.addEventListener('abort', () => {
          clearTimeout(t);
          reject(new DOMException('cancelled', 'AbortError'));
        });
      });
    },
  };
}
