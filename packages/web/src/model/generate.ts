// The seam for generation: the workspace asks a Generator for a scene's new result and knows nothing of how it is
// made. The next part plugs in one that talks to the endpoint through a relative /v1; until then no generator is
// set, and scenes that need a model stay out of date.
import type { SceneResult } from '@powerprompt/player';
import type { Document } from '@powerprompt/syntax';
import type { Way } from './updates';

export interface GenerateRequest {
  scene: string;
  way: Way;
  model: string;
  doc: Document;
  source: string;
  /** The scene's current result, which a patch edits. */
  current?: SceneResult;
}

export interface Generated {
  result: SceneResult;
  costUsd: number;
  ms: number;
  model: string;
}

export interface Generator {
  /** Rejects with the endpoint's own message on failure, and with an AbortError once `signal` aborts. */
  run(req: GenerateRequest, signal: AbortSignal): Promise<Generated>;
}

/** The models an endpoint offers, from its OpenAI compatible `GET <endpoint>/models`; throws its own message. */
export async function listModels(endpoint: string, apiKey: string, signal?: AbortSignal): Promise<string[]> {
  const base = endpoint.replace(/\/+$/, '');
  const res = await fetch(`${base}/models`, {
    headers: apiKey ? { authorization: `Bearer ${apiKey}` } : {},
    signal,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}${text ? `: ${text.slice(0, 200)}` : ''}`);
  let body: { data?: { id: string }[] };
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`not a model list: ${text.slice(0, 120)}`);
  }
  if (!Array.isArray(body.data)) throw new Error('not a model list: no "data"');
  return body.data.map((m) => m.id);
}
