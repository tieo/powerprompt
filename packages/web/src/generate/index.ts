// The generator behind model/generate.ts: patches and redesigns through the endpoint, each checked against the
// models the endpoint lists before it starts, its tokens priced per model.
import { diff, type Document } from '@powerprompt/syntax';
import { listModels, type Generated, type GenerateRequest, type Generator } from '../model/generate';
import { redesign, type Compute, type RenderHost } from './agent';
import { chat, costOf, EndpointError, type Endpoint, type Usage } from './endpoint';
import { applyPatch, jsonOf, patchPrompt, type PatchReply } from './patch';
import { PATCH_SYSTEM } from './prompts';
import { forModel, sceneSource, wordLines } from './scene';

export interface GeneratorDeps {
  endpoint: () => Endpoint;
  host: RenderHost;
  compute: Compute;
  /** How long a listing of the endpoint's models is trusted before the next run lists again. */
  modelsTtlMs?: number;
  patchTimeoutMs?: number;
}

export function createGenerator(d: GeneratorDeps): Generator {
  let models: { at: number; url: string; ids: string[] } | null = null;
  const offered = async (e: Endpoint, signal: AbortSignal) => {
    if (!models || models.url !== e.url || Date.now() - models.at > (d.modelsTtlMs ?? 60_000)) models = { at: Date.now(), url: e.url, ids: await listModels(e.url, e.apiKey, signal) };
    return models.ids;
  };
  return {
    async run(req: GenerateRequest, signal: AbortSignal): Promise<Generated> {
      const t0 = Date.now();
      const e = d.endpoint();
      const ids = await offered(e, signal).catch((err) => {
        if (signal.aborted) throw err;
        throw new EndpointError(`the endpoint did not list its models: ${(err as Error).message}`);
      });
      for (const m of new Set([req.model, ...(req.way === 'redesign' ? [req.critic] : [])]))
        if (!ids.includes(m)) throw new EndpointError(`${m} is not among the models the endpoint offers`);
      const scene = req.doc.scenes.find((s) => s.id === req.scene);
      if (!scene) throw new EndpointError(`no scene ${req.scene}`);
      const model = forModel(req.doc, scene);
      const usage: Record<string, Usage> = {};
      let result;
      let score: number | undefined;
      if (req.way === 'patch' && req.current) {
        const before = req.basis?.doc.scenes.find((s) => s.id === req.scene) ?? null;
        const changes = req.basis ? (diff(req.basis.doc, req.doc).scenes.find((c) => c.id === req.scene) ?? null) : null;
        const a = await chat(
          e,
          {
            model: req.model,
            messages: [
              { role: 'system', content: PATCH_SYSTEM },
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
        const r = await redesign({ endpoint: e, model: req.model, critic: req.critic, scene: model, host: d.host, compute: d.compute, signal });
        Object.assign(usage, r.usage);
        result = r.result;
        if (r.scores.length) score = Math.max(...r.scores);
      }
      const costs = Object.entries(usage).map(([m, u]) => costOf(m, u));
      return { result, costUsd: costs.some((c) => c == null) ? null : costs.reduce((a: number, c) => a + (c as number), 0), ms: Date.now() - t0, model: req.model, score };
    },
  };
}
