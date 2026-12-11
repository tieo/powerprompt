// Claude Code as a model source (spec/requirements.md S16): the `claude` program the Claude Code extension ships, or
// one on PATH, run once per call in print mode with the user's own Claude sign-in. The client's calls are in the
// OpenAI shape; tools go as a written protocol, since print mode runs no tools of the caller.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import * as vscode from 'vscode';
import type { ChatAnswer, ChatMessage, ChatRequest } from '../../web/src/generate/endpoint';

const EXTENSION = 'anthropic.claude-code';
/** Model ids the client sees for Claude Code; the part after the prefix is what `claude --model` takes. */
export const PREFIX = 'claude-code-';
export const CLAUDE_CODE_MODELS = ['haiku', 'sonnet', 'opus'].map((m) => PREFIX + m);
export const isClaudeCode = (id: string) => id.startsWith(PREFIX);

/** The model each alias last ran as, from the init line `claude` writes first; an alias not yet run is absent. */
export const resolvedModels = new Map<string, string>();
const resolvedListeners = new Set<() => void>();
export const onResolved = (f: () => void) => (resolvedListeners.add(f), { dispose: () => resolvedListeners.delete(f) });

/** The `claude` program: the one inside the Claude Code extension first, else one on PATH; null without either. */
export function findClaude(): string | null {
  // POWERPROMPT_CLAUDE names the program to use, or turns the source off as `none` (the end-to-end tests set it).
  const pinned = process.env.POWERPROMPT_CLAUDE;
  if (pinned) return pinned !== 'none' && existsSync(pinned) ? pinned : null;
  const exe = process.platform === 'win32' ? 'claude.exe' : 'claude';
  const ext = vscode.extensions.getExtension(EXTENSION);
  if (ext) {
    const p = join(ext.extensionPath, 'resources', 'native-binary', exe);
    if (existsSync(p)) return p;
  }
  for (const dir of (process.env.PATH ?? '').split(delimiter)) {
    const p = join(dir, exe);
    if (dir && existsSync(p)) return p;
  }
  return null;
}

const textOf = (c: ChatMessage['content']): string => (c == null ? '' : typeof c === 'string' ? c : c.map((p) => (p.type === 'text' ? p.text : '')).join(''));

type Block = { type: 'text'; text: string } | { type: 'image'; source: { type: 'base64'; media_type: string; data: string } };

/**
 * The conversation as one user turn: print mode starts fresh on every call, so earlier turns, tool calls and tool
 * results are written out in order, pictures kept as pictures where they stood.
 */
export function toTurn(messages: ChatMessage[]): { system: string; blocks: Block[] } {
  const system = messages
    .filter((m) => m.role === 'system')
    .map((m) => textOf(m.content))
    .join('\n\n');
  const rest = messages.filter((m) => m.role !== 'system');
  const blocks: Block[] = [];
  const text = (t: string) => {
    const last = blocks[blocks.length - 1];
    if (last?.type === 'text') last.text += t;
    else blocks.push({ type: 'text', text: t });
  };
  const many = rest.length > 1;
  for (const m of rest) {
    if (many) text(`\n\n<${m.role === 'tool' ? `tool_result id="${m.tool_call_id ?? ''}"` : m.role}>\n`);
    if (m.role === 'assistant') {
      if (m.content) text(textOf(m.content));
      for (const c of m.tool_calls ?? []) text(`\n<tool_call>${JSON.stringify({ id: c.id, name: c.function.name, arguments: safeJson(c.function.arguments) })}</tool_call>`);
    } else if (typeof m.content === 'string' || m.content == null) text(m.content ?? '');
    else
      for (const p of m.content) {
        if (p.type === 'text') text(p.text);
        else {
          const d = /^data:([^;,]+);base64,(.*)$/s.exec(p.image_url.url);
          if (!d) throw new Error('a picture for the model is not a data URL');
          blocks.push({ type: 'image', source: { type: 'base64', media_type: d[1], data: d[2] } });
        }
      }
    if (many) text(`\n</${m.role === 'tool' ? 'tool_result' : m.role}>`);
  }
  if (many) text('\n\nAnswer as the assistant to the last turn above.');
  return { system, blocks };
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s || '{}');
  } catch {
    return s;
  }
}

/** How the model calls the caller's tools in a written answer. */
export function toolProtocol(tools: NonNullable<ChatRequest['tools']>): string {
  return [
    'You can call these tools. To call one, answer with one or more lines <tool_call>{"name": "...", "arguments": {...}}</tool_call> and nothing else; the results come back in the next turn as <tool_result>.',
    ...tools.map((t) => `- ${t.function.name}: ${t.function.description}\n  arguments (JSON Schema): ${JSON.stringify(t.function.parameters)}`),
  ].join('\n');
}

/** A written answer as text and tool calls. */
export function fromAnswer(text: string): ChatMessage {
  const calls: NonNullable<ChatMessage['tool_calls']> = [];
  const rest = text.replace(/<tool_call>([\s\S]*?)<\/tool_call>/g, (_, body: string) => {
    const v = safeJson(body.trim()) as { name?: string; arguments?: unknown } | string;
    if (typeof v === 'object' && v && typeof v.name === 'string')
      calls.push({ id: `call_${calls.length + 1}_${Date.now().toString(36)}`, type: 'function', function: { name: v.name, arguments: JSON.stringify(v.arguments ?? {}) } });
    return '';
  });
  const content = rest.trim();
  return { role: 'assistant', content: content || null, ...(calls.length ? { tool_calls: calls } : {}) };
}

/** One call through `claude -p`; rejects with the program's own message. */
export async function claudeChat(bin: string, req: ChatRequest, token: vscode.CancellationToken): Promise<ChatAnswer> {
  const { system, blocks } = toTurn(req.messages);
  const sys = [system, req.tools?.length ? toolProtocol(req.tools) : ''].filter(Boolean).join('\n\n');
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--model', req.model.slice(PREFIX.length), '--tools', '', '--no-session-persistence', '--strict-mcp-config', '--setting-sources', ''];
  if (sys) args.push('--system-prompt', sys);
  const child = spawn(bin, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  const stop = token.onCancellationRequested(() => child.kill());
  let out = '';
  let err = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (err += d));
  child.stdin.end(JSON.stringify({ type: 'user', message: { role: 'user', content: blocks } }) + '\n');
  try {
    const code = await new Promise<number | null>((res, rej) => {
      child.on('error', rej);
      child.on('close', res);
    });
    if (token.isCancellationRequested) throw new Error('cancelled');
    const lines = out.split('\n').map((l) => safeJson(l) as { type?: string; subtype?: string; model?: string } | null);
    const ran = lines.find((m) => m?.type === 'system' && m.subtype === 'init' && typeof m.model === 'string')?.model;
    if (ran && resolvedModels.get(req.model) !== ran) {
      resolvedModels.set(req.model, ran);
      for (const f of resolvedListeners) f();
    }
    const result = out
      .split('\n')
      .map((l) => safeJson(l) as { type?: string; result?: string; is_error?: boolean; usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number } })
      .find((m) => typeof m === 'object' && m?.type === 'result');
    if (!result) throw new Error(`Claude Code answered nothing (exit ${code})${err ? `: ${err.trim().slice(-400)}` : ''}`);
    if (result.is_error) throw new Error(`Claude Code: ${result.result ?? 'failed'}`);
    const message = fromAnswer(result.result ?? '');
    if (!message.content && !message.tool_calls) throw new Error('empty answer');
    const u = result.usage ?? {};
    return { message, usage: { input: u.input_tokens ?? 0, cached: u.cache_read_input_tokens ?? 0, output: u.output_tokens ?? 0 } };
  } finally {
    stop.dispose();
  }
}
