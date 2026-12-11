// The generator behind model/generate.ts: patches and redesigns through a model source (the endpoint, or the models
// VS Code offers), each checked against the models the source lists before it starts, its tokens priced per model.
import { diff, type Document } from '@powerprompt/syntax';
import type { Generated, GenerateRequest, Generator } from '../model/generate';
import type { ModelSource } from '../host';
import { redesign, type Compute, type RenderHost } from './agent';
import { EndpointError, type Usage } from './endpoint';
import { applyPatch, jsonOf, patchPrompt, type PatchReply } from './patch';
import { PATCH_SYSTEM, withRules } from './prompts';
import { forModel, sceneSource, wordLines } from './scene';

export interface GeneratorDeps {
  source: () => ModelSource;
  host: RenderHost;
  compute: Compute;
  /** How long a listing of the source's models is trusted before the next run lists again. */
  modelsTtlMs?: number;
  patchTimeoutMs?: number;
}

export function createGenerator(d: GeneratorDeps): Generator {
  let models: { at: number; source: ModelSource; ids: string[] } | null = null;
  const offered = async (e: ModelSource, signal: AbortSignal) => {
    if (!models || models.source !== e || Date.now() - models.at > (d.modelsTtlMs ?? 60_000)) models = { at: Date.now(), source: e, ids: await e.list(signal) };
    return models.ids;
  };
  return {
    async run(req: GenerateRequest, signal: AbortSignal): Promise<Generated> {
      const t0 = Date.now();
      const e = d.source();
      const ids = await offered(e, signal).catch((err) => {
        if (signal.aborted) throw err;
        throw new EndpointError(`${e.name} did not list its models: ${(err as Error).message}`);
      });
      for (const m of new Set([req.model, ...(req.way === 'redesign' ? [req.critic] : [])]))
        if (!ids.includes(m)) throw new EndpointError(`${m} is not among the models ${e.name} offers`);
      const scene = req.doc.scenes.find((s) => s.id === req.scene);
      if (!scene) throw new EndpointError(`no scene ${req.scene}`);
      const model = forModel(req.doc, scene);
      const usage: Record<string, Usage> = {};
      let result;
      let score: number | undefined;
      if (req.way === 'patch' && req.current) {
        const before = req.basis?.doc.scenes.find((s) => s.id === req.scene) ?? null;
        const changes = req.basis ? (diff(req.basis.doc, req.doc).scenes.find((c) => c.id === req.scene) ?? null) : null;
        const a = await e.chat(
          {
            model: req.model,
            messages: [
              { role: 'system', content: withRules(PATCH_SYSTEM, req.rules) },
              {
                role: 'user',
                content: patchPrompt({
                  id: req.scene,
                  contextBefore: before && req.basis ? forModel(req.basis.doc as Document, before).context : null,
                  sourceBefore: before && req.basis ? sceneSource(req.basis.source, before) : '',
                  sourceAfter: sceneSource(req.source, scene),
                  changes,
                  scene: model,
                  current: req.current,
                }),
              },
            ],
            response_format: { type: 'json_object' },
            max_tokens: 16000,
          },
          signal,
          d.patchTimeoutMs ?? 3 * 60_000,
        );
        usage[req.model] = a.usage;
        const applied = applyPatch(req.current, jsonOf<PatchReply>(typeof a.message.content === 'string' ? a.message.content : null), model, wordLines(scene));
        if ('refused' in applied) throw new EndpointError(`the patch was refused: ${applied.refused}`);
        result = applied.out;
      } else {
        const r = await redesign({ chat: e.chat, model: req.model, critic: req.critic, scene: model, host: d.host, compute: d.compute, signal, rules: req.rules });
        Object.assign(usage, r.usage);
        result = r.result;
        if (r.scores.length) score = Math.max(...r.scores);
      }
      const fed = { general: !!req.rules?.trim(), talk: !!model.context.talkLook, chapter: !!model.context.chapterLook, scene: !!scene.look };
      // A seat pays for its runs: they cost nothing on top, and say so.
      if (e.pricing === 'included') return { result, costUsd: 0, included: true, ms: Date.now() - t0, model: req.model, score, fed };
      const costs = Object.entries(usage).map(([m, u]) => e.cost(m, u));
      return { result, costUsd: costs.some((c) => c == null) ? null : costs.reduce((a: number, c) => a + (c as number), 0), ms: Date.now() - t0, model: req.model, score, fed };
    },
  };
}
