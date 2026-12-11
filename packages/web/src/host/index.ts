// The host interface: what differs between the places the client runs in. The web page reads its source from the
// editor in the page, keeps talks in a folder or this browser, and reaches models through the endpoint in settings;
// the VS Code webview (host/vscode.ts) gets its source from VS Code's text document, moves VS Code's cursor, and
// reaches the models VS Code offers through the extension. Everything else is the same client.
import type { ChatAnswer, ChatRequest, Usage } from '../generate/endpoint';

/** How runs are paid: per token at the endpoint's prices, or included in a seat (Copilot) with no per-call price. */
export type Pricing = 'metered' | 'included';

/** Where model calls go. */
export interface ModelSource {
  /** As messages name it: "the endpoint", "VS Code". */
  name: string;
  pricing: Pricing;
  /** The models offered now; rejects with the source's own message. */
  list(signal: AbortSignal): Promise<string[]>;
  /** One chat call in the OpenAI shape; rejects with an EndpointError carrying the source's own message. */
  chat(req: ChatRequest, signal: AbortSignal, timeoutMs: number): Promise<ChatAnswer>;
  /** What the usage cost; null for a model without a known price. */
  cost(model: string, usage: Usage): number | null;
}

/**
 * Models a host provides itself, in place of the endpoint in settings: their state as the host last saw it.
 * `listing` while asked, `ready` with at least one model, `none` when the host offers none, `failed` with its error.
 */
export interface HostModels {
  /** Where they come from, as the UI names it ("VS Code"). */
  name: string;
  pricing: Pricing;
  state: 'listing' | 'ready' | 'none' | 'failed';
  models: string[];
  /** The host's own words for `none` or `failed`. */
  message?: string;
  /** The model an alias id ran as, where the host has seen it run (`claude-code-sonnet` → `claude-sonnet-5-5`). */
  resolved?: Record<string, string>;
}
