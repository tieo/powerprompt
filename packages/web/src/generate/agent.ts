// A scene redesign as the prototype's agent did it (proto/pipeline generate.mjs, variant c-tools-all): the model
// writes a render, sees it rendered with the real words step by step together with a critic's verdict on the
// pictures, fixes, and stops once the critic gives 8 or more and nothing is cut off, or after 5 renders. The render
// tool and the script runner run in this client; the critic is a call of its own on the critic model.
import { modelName } from '../model/format';
import type { SceneResult, WordBox } from '@powerprompt/player';
import { addUsage, EndpointError, NO_USAGE, type ChatAnswer, type ChatMessage, type ChatRequest, type Usage } from './endpoint';
import { jsonOf } from './patch';
import { AGENT_SYSTEM, CRITIC_SYSTEM, withRules } from './prompts';
import { looksOf, type ModelScene } from './scene';

export const MAX_RENDERS = 5;
const MAX_TURNS = 40;

export interface RenderedStep {
  words: WordBox[];
  faults: number;
  /** The step's picture, a data URL. */
  image: string;
}

/** Shows a render with the scene's real words; one entry per step. */
export interface RenderHost {
  render(scene: string, result: SceneResult, signal: AbortSignal): Promise<RenderedStep[]>;
}

/** Runs a script body in a sandbox and returns its value. */
export type Compute = (code: string, signal: AbortSignal) => Promise<unknown>;

export interface Verdict {
  composition: number;
  typography: number;
  hierarchy: number;
  motion: number | null;
  followsLook: number;
  notGeneric: number;
  note: string;
  fixes: string[];
  overall: number;
}

const CRITERIA = ['composition', 'typography', 'hierarchy', 'motion', 'followsLook', 'notGeneric'] as const;

export function verdictOf(j: Record<string, unknown> | null): Verdict | null {
  if (!j || !CRITERIA.every((c) => Number.isFinite(j[c]) || (c === 'motion' && j[c] === null))) return null;
  const used = CRITERIA.filter((c) => Number.isFinite(j[c]));
  return { ...(j as unknown as Verdict), overall: used.reduce((x, c) => x + (j[c] as number), 0) / used.length };
}

export interface AgentRun {
  result: SceneResult;
  /** Tokens per model: the designer's and the critic's. */
  usage: Record<string, Usage>;
  renders: number;
  turns: number;
  scores: number[];
  passed: boolean;
}

const RENDER_SCHEMA = {
  type: 'object',
  properties: {
    steps: { type: 'integer' },
    html: { type: 'string' },
    css: { type: 'string' },
    js: { type: 'string' },
    libs: { type: 'array', items: { type: 'string', enum: ['gsap', 'flubber'] } },
    viewTransition: { type: 'boolean' },
  },
  required: ['steps', 'html', 'css'],
};

const TOOLS = [
  { type: 'function' as const, function: { name: 'render', description: 'Renders the scene with the real words, every step; answers with measurements, a critique and pictures.', parameters: { type: 'object', properties: { render: RENDER_SCHEMA }, required: ['render'] } } },
  { type: 'function' as const, function: { name: 'compute', description: 'Runs JavaScript as the body of a function in a sandboxed worker (no DOM, no network, 2 s) and answers with its return value.', parameters: { type: 'object', properties: { code: { type: 'string' } }, required: ['code'] } } },
];

export interface AgentOptions {
  chat: (req: ChatRequest, signal: AbortSignal, timeoutMs: number) => Promise<ChatAnswer>;
  model: string;
  critic: string;
  scene: ModelScene;
  host: RenderHost;
  compute: Compute;
  signal: AbortSignal;
  /** The user's general rules, added to the designer's system prompt. */
  rules?: string;
  /** Per call: the designer's turns run long, the critic's are short. */
  turnTimeoutMs?: number;
}

export async function redesign(o: AgentOptions): Promise<AgentRun> {
  const usage: Record<string, Usage> = {};
  const count = (model: string, u: Usage) => (usage[model] = addUsage(usage[model] ?? NO_USAGE, u));
  const messages: ChatMessage[] = [
    { role: 'system', content: withRules(AGENT_SYSTEM, o.rules) },
    { role: 'user', content: `Scene:\n${JSON.stringify(o.scene, null, 1)}\n\nDesign the scene, render it, look, fix; at most ${MAX_RENDERS} renders.` },
  ];
  let renders = 0;
  let turns = 0;
  let lastAnswer = '';
  const scores: number[] = [];
  let best: { result: SceneResult; pass: boolean; overall: number } | null = null;

  while (turns < MAX_TURNS) {
    turns++;
    const a = await o.chat({ model: o.model, messages, tools: TOOLS, max_tokens: 32000 }, o.signal, o.turnTimeoutMs ?? 10 * 60_000);
    count(o.model, a.usage);
    messages.push({ role: 'assistant', content: a.message.content ?? null, ...(a.message.tool_calls?.length ? { tool_calls: a.message.tool_calls } : {}) });
    const calls = a.message.tool_calls ?? [];
    if (!calls.length) {
      const text = typeof a.message.content === 'string' ? a.message.content : '';
      // A tool call written as text that did not parse (a slip in the escaping of a long render) is sent back with
      // what was wrong, so the model sends it again instead of the run ending without a design.
      const broken = /<tool_call>([\s\S]*?)(<\/tool_call>|$)/.exec(text);
      if (broken && turns < MAX_TURNS) {
        lastAnswer = text;
        messages.push({ role: 'user', content: `Your tool call was not valid JSON (${jsonError(broken[1])}). Send the call again as <tool_call>{"name": ..., "arguments": {...}}</tool_call> with valid JSON.` });
        continue;
      }
      lastAnswer = text;
      // A model that answers with the render itself instead of calling the tool still delivers it.
      if (!best) {
        const r = jsonOf<SceneResult>(typeof a.message.content === 'string' ? a.message.content : null);
        if (r?.html != null) best = { result: r, pass: false, overall: 0 };
      }
      break;
    }
    const pictures: string[] = [];
    for (const c of calls) {
      let args: Record<string, unknown>;
      try {
        args = JSON.parse(c.function.arguments || '{}');
      } catch {
        messages.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify({ error: 'the arguments are not JSON' }) });
        continue;
      }
      if (c.function.name === 'render') {
        if (renders >= MAX_RENDERS) {
          messages.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify({ refused: `all ${MAX_RENDERS} renders used; finish with what you have` }) });
          continue;
        }
        renders++;
        const result = args.render as SceneResult;
        let steps: RenderedStep[];
        try {
          steps = await o.host.render(o.scene.id, result, o.signal);
        } catch (e) {
          if (o.signal.aborted) throw e;
          messages.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify({ error: `render failed: ${(e as Error).message}`, rendersLeft: MAX_RENDERS - renders }) });
          continue;
        }
        const failures = steps.flatMap((s, k) => s.words.filter((w) => w.shown && w.cut > 0).map((w) => ({ step: k, id: w.id, cut: w.cut, of: w.letters })));
        const pass = failures.length === 0 && steps.every((s) => s.faults === 0);
        const critique = await criticise(o, steps.map((s) => s.image), count);
        if (critique) scores.push(critique.overall);
        const overall = critique?.overall ?? 0;
        if (!best || (pass && !best.pass) || (pass === best.pass && overall >= best.overall)) best = { result, pass, overall };
        const answer = {
          pass,
          failures,
          steps: steps.map((s, k) => ({ step: k, faults: s.faults, words: s.words.map((w) => ({ id: w.id, box: round(w.box), letters: w.letters, cut: w.cut, shown: w.shown })) })),
          critique,
          stop: pass && overall >= 8,
          rendersLeft: MAX_RENDERS - renders,
        };
        messages.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(answer) });
        pictures.push(...steps.map((s) => s.image));
      } else if (c.function.name === 'compute') {
        let out: unknown;
        try {
          out = { result: await o.compute(String(args.code ?? ''), o.signal) };
        } catch (e) {
          if (o.signal.aborted) throw e;
          out = { error: (e as Error).message };
        }
        messages.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(out) });
      } else messages.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify({ error: `no tool ${c.function.name}` }) });
    }
    if (pictures.length)
      messages.push({
        role: 'user',
        content: [{ type: 'text', text: `The ${pictures.length} step picture(s) of the last render, in order.` }, ...pictures.map((url) => ({ type: 'image_url' as const, image_url: { url } }))],
      });
  }
  if (!best) {
    // The answer goes along as data for the log and the report; the message stays short for the screen.
    console.warn('answered without a design', { model: o.model, turns, renders, answer: lastAnswer.slice(0, 1500) });
    throw new EndpointError(`${modelName(o.model)} answered without a design`);
  }
  return { result: best.result, usage, renders, turns, scores, passed: best.pass };
}

const round = (b: { x: number; y: number; w: number; h: number }) => ({ x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) });

/** The critic's verdict on the step pictures, or null when it gave none usable; its failure never ends the run. */
async function criticise(o: AgentOptions, images: string[], count: (m: string, u: Usage) => void): Promise<Verdict | null> {
  const looks = looksOf(o.scene);
  const text = `Look instructions:\n${looks.map((l) => '- ' + l).join('\n') || '- (none)'}\n\n${images.length} state screenshot(s) follow in order.`;
  try {
    const a = await o.chat(
      {
        model: o.critic,
        messages: [{ role: 'system', content: CRITIC_SYSTEM }, { role: 'user', content: [{ type: 'text', text }, ...images.map((url) => ({ type: 'image_url' as const, image_url: { url } }))] }],
        response_format: { type: 'json_object' },
        max_tokens: 2000,
      },
      o.signal,
      3 * 60_000,
    );
    count(o.critic, a.usage);
    return verdictOf(jsonOf(typeof a.message.content === 'string' ? a.message.content : null));
  } catch (e) {
    if (o.signal.aborted) throw e;
    console.warn('critic failed', e);
    return null;
  }
}

/** What is wrong with a tool call's JSON, in the parser's words, for the model to fix. */
function jsonError(body: string): string {
  try {
    JSON.parse(body.trim());
    return 'it has no "name"';
  } catch (e) {
    return (e as Error).message;
  }
}
