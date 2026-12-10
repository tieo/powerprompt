// Calls to the endpoint's OpenAI compatible chat completions, with every way a call can go wrong turned into an
// error carrying the endpoint's own words where it gave any: no answer in time, an error status, an empty or broken
// body, a body that broke off, a cancel.
import type { ModelSource } from '../host';
import prices from './prices.json';

export interface Usage {
  input: number;
  cached: number;
  output: number;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null | ({ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } })[];
  tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
}

export interface ChatRequest {
  model: string;
  messages: ChatMessage[];
  tools?: { type: 'function'; function: { name: string; description: string; parameters: object } }[];
  response_format?: object;
  max_tokens?: number;
}

export interface ChatAnswer {
  message: ChatMessage;
  usage: Usage;
}

/** A failure the endpoint reported or a call that came back unusable; `message` is shown to the user as it is. */
export class EndpointError extends Error {
  constructor(
    message: string,
    readonly status: number | null = null,
  ) {
    super(message);
    this.name = 'EndpointError';
  }
}

export interface Endpoint {
  url: string;
  apiKey: string;
}

const base = (e: Endpoint) => e.url.replace(/\/+$/, '');

/** One chat call. Rejects with an EndpointError, or with the abort reason once `signal` aborts. */
export async function chat(e: Endpoint, req: ChatRequest, signal: AbortSignal, timeoutMs: number): Promise<ChatAnswer> {
  const timeout = AbortSignal.timeout(timeoutMs);
  const both = AbortSignal.any([signal, timeout]);
  let res: Response;
  let text: string;
  try {
    res = await fetch(`${base(e)}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(e.apiKey ? { authorization: `Bearer ${e.apiKey}` } : {}) },
      body: JSON.stringify(req),
      signal: both,
    });
    text = await res.text();
  } catch (err) {
    if (signal.aborted) throw signal.reason ?? new DOMException('cancelled', 'AbortError');
    if (timeout.aborted) throw new EndpointError(`no answer within ${Math.round(timeoutMs / 1000)} s`);
    // The connection closed before the answer was complete.
    const cause = (err as { cause?: { message?: string; code?: string } }).cause;
    throw new EndpointError(`the answer broke off: ${(err as Error).message}${cause ? ` (${cause.code ?? cause.message})` : ''}`);
  }
  if (!res.ok) throw new EndpointError(`${res.status} ${ownMessage(text) || res.statusText}`, res.status);
  if (!text.trim()) throw new EndpointError('empty answer');
  let body: { choices?: { message?: ChatMessage }[]; usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } } };
  try {
    body = JSON.parse(text);
  } catch {
    throw new EndpointError(`broken answer: ${text.slice(0, 120)}`);
  }
  const message = body.choices?.[0]?.message;
  if (!message || (!message.content && !message.tool_calls?.length)) throw new EndpointError('empty answer');
  const cached = body.usage?.prompt_tokens_details?.cached_tokens ?? 0;
  return {
    message,
    usage: { input: (body.usage?.prompt_tokens ?? 0) - cached, cached, output: body.usage?.completion_tokens ?? 0 },
  };
}

/** The endpoint's message from an error body ({"error": {"message"}} or {"message"}), else its first words. */
export function ownMessage(text: string): string {
  try {
    const j = JSON.parse(text);
    const m = j?.error?.message ?? j?.message ?? (typeof j?.error === 'string' ? j.error : null);
    if (m) return String(m);
  } catch {
    /* not JSON: the text itself is the message */
  }
  return text.trim().slice(0, 200);
}

/** What usage costs on a model, or null for a model without a known price. */
export function costOf(model: string, u: Usage): number | null {
  const p = (prices.perMillion as Record<string, { input: number; output: number; cacheRead: number } | undefined>)[model];
  if (!p) return null;
  return (u.input * p.input + u.cached * p.cacheRead + u.output * p.output) / 1e6;
}

export const addUsage = (a: Usage, b: Usage): Usage => ({ input: a.input + b.input, cached: a.cached + b.cached, output: a.output + b.output });
export const NO_USAGE: Usage = { input: 0, cached: 0, output: 0 };

/** The models an endpoint offers, from its OpenAI compatible `GET <endpoint>/models`; fails with its own message. */
export async function listModels(endpoint: string, apiKey: string, signal?: AbortSignal): Promise<string[]> {
  let res: Response;
  let text: string;
  try {
    res = await fetch(`${endpoint.replace(/\/+$/, '')}/models`, { headers: apiKey ? { authorization: `Bearer ${apiKey}` } : {}, signal });
    text = await res.text();
  } catch (err) {
    if (signal?.aborted) throw signal.reason;
    const cause = (err as { cause?: { message?: string; code?: string } }).cause;
    throw new EndpointError(`no answer: ${(err as Error).message}${cause ? ` (${cause.code ?? cause.message})` : ''}`);
  }
  if (!res.ok) throw new EndpointError(`${res.status} ${ownMessage(text) || res.statusText}`, res.status);
  let body: { data?: { id: string }[] };
  try {
    body = JSON.parse(text);
  } catch {
    throw new EndpointError(`not a model list: ${text.slice(0, 120)}`);
  }
  if (!Array.isArray(body.data)) throw new EndpointError('not a model list: no "data"');
  return body.data.map((m) => m.id);
}

/** The endpoint in settings as a model source: its listing, its chat completions, its prices. */
export function endpointSource(e: Endpoint): ModelSource {
  return {
    name: 'the endpoint',
    pricing: 'metered',
    list: (signal) => listModels(e.url, e.apiKey, signal),
    chat: (req, signal, timeoutMs) => chat(e, req, signal, timeoutMs),
    cost: costOf,
  };
}
