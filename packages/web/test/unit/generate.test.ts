// The generator against a stub endpoint: every way an outside call can go (no answer, an answer twice, too late,
// empty, broken, broken off halfway, 429, cancelled mid-run), the model check, and a patch and a redesign end to end.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { parse } from '@powerprompt/syntax';
import { createGenerator } from '../../src/generate';
import type { RenderHost } from '../../src/generate/agent';
import { chat, endpointSource, EndpointError } from '../../src/generate/endpoint';
import { EXAMPLE } from '../../src/fixtures/example';
import { doc, source } from './talk';

type Handler = (req: IncomingMessage, body: string, res: ServerResponse) => void;
let handler: Handler = () => {};
const calls: { url: string; body: any }[] = [];
let url = '';
const server = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    calls.push({ url: req.url ?? '', body: body ? JSON.parse(body) : null });
    handler(req, body, res);
  });
});
beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
});
afterAll(() => {
  server.closeAllConnections();
  return new Promise<void>((r) => server.close(() => r()));
});
afterEach(() => {
  calls.length = 0;
});

const json = (res: ServerResponse, status: number, v: unknown) => res.writeHead(status, { 'content-type': 'application/json', connection: 'close' }).end(typeof v === 'string' ? v : JSON.stringify(v));
const MODELS = { data: ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'].map((id) => ({ id })) };
const answer = (content: string | null, extra: object = {}, usage = { prompt_tokens: 1000, completion_tokens: 200 }) => ({ choices: [{ message: { role: 'assistant', content, ...extra } }], usage });
const e = () => ({ url, apiKey: 'k' });
const req = { model: 'claude-haiku-5-5', messages: [{ role: 'user' as const, content: 'hi' }] };
const never = new AbortController().signal;

describe('one call to the endpoint', () => {
  it('ends with its own words when nothing answers in time', async () => {
    handler = () => {};
    await expect(chat(e(), req, never, 300)).rejects.toThrow('no answer within 0 s');
  });
  it('reads a 429 as the endpoint wrote it', async () => {
    handler = (_q, _b, res) => json(res, 429, { error: { message: 'rate limit reached for requests', type: 'rate_limit' } });
    const err = await chat(e(), req, never, 5000).catch((x) => x);
    expect(err).toBeInstanceOf(EndpointError);
    expect(err.message).toBe('429 rate limit reached for requests');
    expect(err.status).toBe(429);
  });
  it('refuses an empty answer, an answer without a message and a broken one', async () => {
    handler = (_q, _b, res) => json(res, 200, '');
    await expect(chat(e(), req, never, 5000)).rejects.toThrow('empty answer');
    handler = (_q, _b, res) => json(res, 200, { choices: [] });
    await expect(chat(e(), req, never, 5000)).rejects.toThrow('empty answer');
    handler = (_q, _b, res) => json(res, 200, '{"choices": [{"message": ');
    await expect(chat(e(), req, never, 5000)).rejects.toThrow('broken answer');
    // Two answers in one body are no answer either.
    handler = (_q, _b, res) => json(res, 200, JSON.stringify(answer('a')) + JSON.stringify(answer('b')));
    await expect(chat(e(), req, never, 5000)).rejects.toThrow('broken answer');
  });
  it('notices an answer that broke off halfway', async () => {
    handler = (_q, _b, res) => {
      res.writeHead(200, { 'content-type': 'application/json', 'content-length': '5000' });
      res.write('{"choices": [{"message": {"role": "assistant", "content": "half');
      setTimeout(() => res.socket?.destroy(), 20);
    };
    await expect(chat(e(), req, never, 5000)).rejects.toThrow('the answer broke off');
  });
  it('stops at once when cancelled, and an answer after that changes nothing', async () => {
    let late: (() => void) | null = null;
    handler = (_q, _b, res) => (late = () => json(res, 200, answer('too late')));
    const ac = new AbortController();
    const p = chat(e(), req, ac.signal, 5000);
    await new Promise((r) => setTimeout(r, 50));
    ac.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    (late as (() => void) | null)?.();
  });
});

const host: RenderHost = {
  async render(_scene, result) {
    const cut = /CUT/.test(result.css ?? '') ? 3 : 0;
    return [0, 1].map(() => ({ words: [{ id: 'gps/t1', box: { x: 0, y: 0, w: 10, h: 10 }, letters: 47, cut, shown: true }], faults: 0, image: 'data:image/jpeg;base64,AA==' }));
  },
};
const gen = () => createGenerator({ source: () => endpointSource(e()), host, compute: async (code) => new Function(code)() });
const verdict = { composition: 9, typography: 8, hierarchy: 8, motion: 8, followsLook: 9, notGeneric: 8, note: 'good', fixes: ['a', 'b', 'c'] };

describe('the generator', () => {
  it('runs only a model the endpoint lists', async () => {
    handler = (q, _b, res) => (q.url === '/v1/models' ? json(res, 200, MODELS) : json(res, 500, 'no'));
    const err = await gen()
      .run({ scene: 'gps', way: 'patch', model: 'gpt-5.5', doc, source, current: EXAMPLE.versions.gps[0].result, critic: 'claude-opus-5-5' }, never)
      .catch((x) => x);
    expect(err.message).toBe('gpt-5.5 is not among the models the endpoint offers');
    expect(calls.filter((c) => c.url.endsWith('/chat/completions'))).toEqual([]);
  });

  it('patches the current result from the source diff and prices the tokens', async () => {
    const after = source.replace('the arrows morph into one net arrow', 'the arrows merge into one thick arrow');
    const next = parse(after, doc);
    const css = EXAMPLE.versions.gps[0].result.css!;
    const search = css.slice(css.indexOf('#gps'), css.indexOf('#gps') + 20);
    handler = (q, _b, res) =>
      q.url === '/v1/models' ? json(res, 200, MODELS) : json(res, 200, answer(JSON.stringify({ steps: null, edits: [{ field: 'css', search, replace: search + ' ' }] })));
    const out = await gen().run({ scene: 'gps', way: 'patch', model: 'claude-haiku-5-5', doc: next, source: after, current: EXAMPLE.versions.gps[0].result, basis: { doc, source }, critic: 'claude-opus-5-5' }, never);
    expect(out.result.css).toContain(search + ' ');
    expect(out.costUsd).toBeCloseTo((1000 * 0.1 + 200 * 0.5) / 1e6, 9);
    const sent = calls.find((c) => c.url.endsWith('/chat/completions'))!.body;
    expect(sent.messages[1].content).toContain('the arrows merge into one thick arrow');
    expect(sent.messages[1].content).toContain('the arrows morph into one net arrow');
    expect(sent.messages[1].content).toContain('#scene(');
  });

  it('refuses a patch whose search is not in the result', async () => {
    handler = (q, _b, res) => (q.url === '/v1/models' ? json(res, 200, MODELS) : json(res, 200, answer(JSON.stringify({ edits: [{ field: 'css', search: 'nowhere', replace: 'x' }] }))));
    await expect(gen().run({ scene: 'gps', way: 'patch', model: 'claude-haiku-5-5', doc, source, current: EXAMPLE.versions.gps[0].result, critic: 'claude-opus-5-5' }, never)).rejects.toThrow(
      'the patch was refused: search not found exactly once',
    );
  });

  it('redesigns with the render tool and the critic until the render passes with 8 or more', async () => {
    let turn = 0;
    handler = (q, b, res) => {
      if (q.url === '/v1/models') return json(res, 200, MODELS);
      const body = JSON.parse(b);
      if (body.model === 'claude-opus-5-5') return json(res, 200, answer(JSON.stringify(verdict), {}, { prompt_tokens: 2000, completion_tokens: 100 }));
      turn++;
      const render = { steps: 2, html: '<div data-pp="gps/t1"></div>', css: turn === 1 ? '/* CUT */' : '#gps{}' };
      if (turn <= 2) return json(res, 200, answer('Three concepts...', { tool_calls: [{ id: `c${turn}`, type: 'function', function: { name: 'render', arguments: JSON.stringify({ render }) } }] }));
      return json(res, 200, answer('done'));
    };
    const out = await gen().run({ scene: 'gps', way: 'redesign', model: 'claude-sonnet-5-5', doc, source, critic: 'claude-opus-5-5' }, never);
    // The first render cut letters off; the second passed and is the result.
    expect(out.result.css).toBe('#gps{}');
    const toolAnswers = calls
      .filter((c) => c.body?.model === 'claude-sonnet-5-5')
      .at(-1)!
      .body.messages.filter((m: any) => m.role === 'tool')
      .map((m: any) => JSON.parse(m.content));
    expect(toolAnswers.map((a: any) => [a.pass, a.stop])).toEqual([
      [false, false],
      [true, true],
    ]);
    // Pictures go to the designer after each render, and to the critic.
    expect(calls.filter((c) => c.body?.model === 'claude-opus-5-5').length).toBe(2);
    expect(out.costUsd).toBeCloseTo((3 * 1000 * 2 + 3 * 200 * 10 + 2 * (2000 * 4 + 100 * 20)) / 1e6, 9);
  });

  it('sends a tool call written as broken JSON back to the model, which sends it again, instead of ending without a design', async () => {
    let turn = 0;
    handler = (q, b, res) => {
      if (q.url === '/v1/models') return json(res, 200, MODELS);
      const body = JSON.parse(b);
      if (body.model === 'claude-opus-5-5') return json(res, 200, answer(JSON.stringify(verdict)));
      turn++;
      if (turn === 1) return json(res, 200, answer('<tool_call>{"name": "render", "arguments": {"render": {"html": "<div class="x"></div>"}}}</tool_call>'));
      const render = { steps: 2, html: '<div data-pp="gps/t1"></div>', css: '#gps{}' };
      if (turn === 2) return json(res, 200, answer('again', { tool_calls: [{ id: 'c2', type: 'function', function: { name: 'render', arguments: JSON.stringify({ render }) } }] }));
      return json(res, 200, answer('done'));
    };
    const out = await gen().run({ scene: 'gps', way: 'redesign', model: 'claude-sonnet-5-5', doc, source, critic: 'claude-opus-5-5' }, never);
    expect(out.result.css).toBe('#gps{}');
    const told = calls.filter((c) => c.body?.model === 'claude-sonnet-5-5')[1].body.messages.at(-1);
    expect(told.role).toBe('user');
    expect(told.content).toMatch(/not valid JSON/);
  });

  it('stops a redesign cancelled mid-run without another call', async () => {
    const ac = new AbortController();
    let n = 0;
    handler = (q, _b, res) => {
      if (q.url === '/v1/models') return json(res, 200, MODELS);
      n++;
      setTimeout(() => ac.abort(), 10);
      setTimeout(() => json(res, 200, answer('late', { tool_calls: [{ id: 'c', type: 'function', function: { name: 'render', arguments: '{"render":{"steps":1,"html":"","css":""}}' } }] })), 100);
    };
    const err = await gen()
      .run({ scene: 'gps', way: 'redesign', model: 'claude-sonnet-5-5', doc, source, critic: 'claude-opus-5-5' }, ac.signal)
      .catch((x) => x);
    expect(err.name).toBe('AbortError');
    await new Promise((r) => setTimeout(r, 200));
    expect(n).toBe(1);
  });

  it('fails with the endpoint message when the model list itself fails', async () => {
    handler = (_q, _b, res) => json(res, 401, { error: { message: 'invalid api key' } });
    await expect(gen().run({ scene: 'gps', way: 'patch', model: 'claude-haiku-5-5', doc, source, current: EXAMPLE.versions.gps[0].result, critic: 'x' }, never)).rejects.toThrow(
      'the endpoint did not list its models: 401 invalid api key',
    );
  });
});

describe('the user’s general rules', () => {
  it('go into the system prompt of a patch, and the result records which tiers were told', async () => {
    const after = source.replace('the arrows morph into one net arrow', 'the arrows merge into one thick arrow');
    const next = parse(after, doc);
    const css = EXAMPLE.versions.gps[0].result.css!;
    const search = css.slice(css.indexOf('#gps'), css.indexOf('#gps') + 20);
    handler = (q, _b, res) =>
      q.url === '/v1/models' ? json(res, 200, MODELS) : json(res, 200, answer(JSON.stringify({ steps: null, edits: [{ field: 'css', search, replace: search + ' ' }] })));
    const out = await gen().run({ scene: 'gps', way: 'patch', model: 'claude-haiku-5-5', doc: next, source: after, current: EXAMPLE.versions.gps[0].result, basis: { doc, source }, critic: 'claude-opus-5-5', rules: 'Never use red.' }, never);
    const sent = calls.find((c) => c.url.endsWith('/chat/completions'))!.body;
    expect(sent.messages[0].content).toContain('Never use red.');
    expect(out.fed).toEqual({ general: true, talk: true, chapter: true, scene: true });
  });
  it('are no block of the prompt where there are none', async () => {
    const { withRules } = await import('../../src/generate/prompts');
    expect(withRules('SYS')).toBe('SYS');
    expect(withRules('SYS', '   ')).toBe('SYS');
  });
});
