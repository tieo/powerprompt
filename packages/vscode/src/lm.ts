// The models VS Code offers (Copilot, and any other vendor's) through vscode.lm, and Claude Code's (claude.ts), with calls in the OpenAI shape the
// client's generator speaks: system and tool messages, tool calls and pictures translated both ways.
import * as vscode from 'vscode';
import type { ChatAnswer, ChatMessage, ChatRequest } from '../../web/src/generate/endpoint';
import type { HostModels } from '../../web/src/host';
import { CLAUDE_CODE_MODELS, claudeChat, findClaude, isClaudeCode, onResolved, resolvedModels } from './claude';

export type ModelsState = Omit<HostModels, 'name' | 'pricing'>;

const COPILOT = 'github.copilot-chat';
const RESOLVED_KEY = 'powerprompt.resolvedModels';

/** VS Code's chat models as the preview lists them, kept current with VS Code's own change event. */
export class Models implements vscode.Disposable {
  state: ModelsState = { state: 'listing', models: [] };
  private emitter = new vscode.EventEmitter<ModelsState>();
  readonly onDidChange = this.emitter.event;
  private sub = vscode.lm.onDidChangeChatModels(() => void this.refresh());
  private round = 0;
  // What each Claude Code alias ran as survives a reload, so names are known before the first run of a session.
  private resolvedSub = onResolved(() => {
    void this.memo?.update(RESOLVED_KEY, Object.fromEntries(resolvedModels));
    this.set({ ...this.state, resolved: Object.fromEntries(resolvedModels) });
  });

  constructor(private memo?: vscode.Memento) {
    for (const [k, v] of Object.entries(memo?.get<Record<string, string>>(RESOLVED_KEY) ?? {})) if (!resolvedModels.has(k)) resolvedModels.set(k, v);
  }

  async refresh(): Promise<ModelsState> {
    const round = ++this.round;
    this.set({ state: 'listing', models: [] });
    let next: ModelsState;
    try {
      const all = await vscode.lm.selectChatModels();
      // Claude Code's models (the user's Claude sign-in) beside VS Code's own, where its program is there.
      const models = [...new Set(all.map((m) => m.id)), ...(findClaude() ? CLAUDE_CODE_MODELS : [])];
      next = models.length ? { state: 'ready', models } : { state: 'none', models: [], message: noModelReason() };
    } catch (e) {
      next = { state: 'failed', models: [], message: messageOf(e) };
    }
    if (resolvedModels.size) next.resolved = Object.fromEntries(resolvedModels);
    if (round === this.round) this.set(next);
    return this.state;
  }

  private set(s: ModelsState) {
    this.state = s;
    this.emitter.fire(s);
  }

  dispose() {
    this.sub.dispose();
    this.resolvedSub.dispose();
    this.emitter.dispose();
  }
}

/** Why VS Code lists no model, from what is installed: no Copilot Chat, or Copilot without a model for this user. */
function noModelReason(): string {
  if (!vscode.extensions.getExtension(COPILOT)) return 'Neither GitHub Copilot Chat nor Claude Code is installed in this window.';
  return 'GitHub Copilot offers no model yet: sign in to GitHub Copilot, or check that the seat allows chat.';
}

/** VS Code's own words for a failure; a LanguageModelError names its kind (NoPermissions, Blocked, NotFound). */
export function messageOf(e: unknown): string {
  if (e instanceof vscode.LanguageModelError) return `${e.message || e.code}${e.code && !e.message.includes(e.code) ? ` (${e.code})` : ''}`;
  return e instanceof Error ? e.message : String(e);
}

/** One chat call on the model with this id; rejects with VS Code's own message. */
export async function chat(req: ChatRequest, token: vscode.CancellationToken): Promise<ChatAnswer> {
  if (isClaudeCode(req.model)) {
    const bin = findClaude();
    if (!bin) throw new Error('Claude Code is not installed in this window');
    return claudeChat(bin, req, token);
  }
  const [model] = await vscode.lm.selectChatModels({ id: req.model });
  if (!model) throw new Error(`${req.model} is not among the models VS Code offers`);
  const res = await model.sendRequest(
    toMessages(req.messages),
    {
      justification: 'powerprompt designs the scenes of your talk with it.',
      ...(req.tools?.length
        ? { tools: req.tools.map((t) => ({ name: t.function.name, description: t.function.description, inputSchema: t.function.parameters })), toolMode: vscode.LanguageModelChatToolMode.Auto }
        : {}),
    },
    token,
  );
  let text = '';
  const calls: NonNullable<ChatMessage['tool_calls']> = [];
  for await (const part of res.stream) {
    if (part instanceof vscode.LanguageModelTextPart) text += part.value;
    else if (part instanceof vscode.LanguageModelToolCallPart) calls.push({ id: part.callId, type: 'function', function: { name: part.name, arguments: JSON.stringify(part.input ?? {}) } });
  }
  if (!text && !calls.length) throw new Error('empty answer');
  // vscode.lm reports no token counts; a seat pays for the call, so none are needed for its cost.
  return { message: { role: 'assistant', content: text || null, ...(calls.length ? { tool_calls: calls } : {}) }, usage: { input: 0, cached: 0, output: 0 } };
}

/**
 * The OpenAI messages as vscode.lm takes them. vscode.lm has no system role, so a system message is the first user
 * message; a tool answer is a user message holding the tool result; a picture is a data part.
 */
export function toMessages(messages: ChatMessage[]): vscode.LanguageModelChatMessage[] {
  return messages.map((m) => {
    if (m.role === 'tool') return vscode.LanguageModelChatMessage.User([new vscode.LanguageModelToolResultPart(m.tool_call_id ?? '', [new vscode.LanguageModelTextPart(textOf(m.content))])]);
    if (m.role === 'assistant') {
      const parts: (vscode.LanguageModelTextPart | vscode.LanguageModelToolCallPart)[] = [];
      if (m.content) parts.push(new vscode.LanguageModelTextPart(textOf(m.content)));
      for (const c of m.tool_calls ?? []) parts.push(new vscode.LanguageModelToolCallPart(c.id, c.function.name, argsOf(c.function.arguments)));
      return vscode.LanguageModelChatMessage.Assistant(parts);
    }
    if (typeof m.content === 'string' || m.content == null) return vscode.LanguageModelChatMessage.User(m.content ?? '');
    return vscode.LanguageModelChatMessage.User(
      m.content.map((p) => {
        if (p.type === 'text') return new vscode.LanguageModelTextPart(p.text);
        const d = /^data:([^;,]+);base64,(.*)$/s.exec(p.image_url.url);
        if (!d) throw new Error('a picture for the model is not a data URL');
        return vscode.LanguageModelDataPart.image(Buffer.from(d[2], 'base64'), d[1]);
      }),
    );
  });
}

const textOf = (c: ChatMessage['content']): string => (c == null ? '' : typeof c === 'string' ? c : c.map((p) => (p.type === 'text' ? p.text : '')).join(''));

/** A tool call's arguments as an object; arguments that are no JSON object go as they came, for the model to see. */
function argsOf(s: string): object {
  try {
    const v = JSON.parse(s || '{}');
    return v && typeof v === 'object' ? v : { value: v };
  } catch {
    return { arguments: s };
  }
}
