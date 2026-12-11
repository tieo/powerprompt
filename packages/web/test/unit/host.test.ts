// A host's own models (VS Code's): what a seat-paid run costs and how it shows, the model picked per action, the
// source's own words when it lists none or refuses.
import { describe, expect, it } from 'vitest';
import { hostDefaults } from '../../src/app/store';
import { createGenerator } from '../../src/generate';
import type { RenderHost } from '../../src/generate/agent';
import { EndpointError, type ChatRequest } from '../../src/generate/endpoint';
import type { ModelSource } from '../../src/host';
import { costText, estimateText, talkEstimate } from '../../src/model/estimates';
import { split } from '../../src/model/spend';
import { EXAMPLE } from '../../src/fixtures/example';
import { doc, source } from './talk';

const never = new AbortController().signal;
const host: RenderHost = { render: async () => [] };

/** A seat's models: lists `models`, answers every call with `reply`, or fails as `fail` says. */
function seat(models: string[], reply: (req: ChatRequest) => string, fail?: string): ModelSource {
  return {
    name: 'VS Code',
    pricing: 'included',
    list: async () => models,
    chat: async (req) => {
      if (fail) throw new EndpointError(fail);
      return { message: { role: 'assistant', content: reply(req) }, usage: { input: 0, cached: 0, output: 0 } };
    },
    cost: () => 0,
  };
}

describe('models a seat pays for', () => {
  const css = EXAMPLE.versions.gps[0].result.css!;
  const search = css.slice(css.indexOf('#gps'), css.indexOf('#gps') + 20);
  const patch = () => JSON.stringify({ edits: [{ field: 'css', search, replace: search + ' ' }] });
  const run = (s: ModelSource, model = 'claude-haiku-4.5') =>
    createGenerator({ source: () => s, host, compute: async () => null }).run({ scene: 'gps', way: 'patch', model, doc, source, current: EXAMPLE.versions.gps[0].result, critic: model }, never);

  it('a run costs nothing on top and says it is included', async () => {
    const out = await run(seat(['claude-haiku-4.5'], patch));
    expect(out.costUsd).toBe(0);
    expect(out.included).toBe(true);
  });

  it('a model the host does not offer fails in the host’s name', async () => {
    await expect(run(seat(['gpt-5'], patch))).rejects.toThrow('claude-haiku-4.5 is not among the models VS Code offers');
  });

  it('a refusal keeps the host’s own words', async () => {
    await expect(run(seat(['claude-haiku-4.5'], patch, 'Request blocked by content policy (Blocked)'))).rejects.toThrow('Request blocked by content policy (Blocked)');
  });

  it('an estimate on a seat is its time alone, and a cost shows "included"', () => {
    const e = { n: 3, usd: [0, 0] as [number, number], ms: [9000, 11000] as [number, number] };
    expect(estimateText(e, 1, 'included')).toBe('9 to 11 s');
    expect(talkEstimate([], 'claude-opus-4.1', 12, 'included')).toBe('included');
    expect(costText(0.3, 'included')).toBe('included');
    expect(costText(null, 'metered')).toBe('cost unknown');
    expect(costText(0.3, 'metered', true)).toBe('~$0.30');
  });

  it('the spend split counts seat runs apart and adds nothing for them', () => {
    const s = split([{ scene: 'gps', way: 'patch', model: 'm', costUsd: 0, included: true, ms: 1 }, { scene: 'gps', way: 'patch', model: 'm', costUsd: 0.5, ms: 1 }], ['gps']);
    expect(s.included).toBe(1);
    expect(s.total).toBe(0.5);
  });
});

describe('the model per action from what the host offers', () => {
  it('takes the newest Haiku, Sonnet and Opus', () => {
    expect(hostDefaults(['gpt-5', 'claude-haiku-4.5', 'claude-sonnet-4', 'claude-sonnet-4.5', 'claude-opus-4.1'])).toEqual({ patch: 'claude-haiku-4.5', redesign: 'claude-sonnet-4.5', final: 'claude-opus-4.1' });
  });
  it('falls back to Sonnet for the final generation, then to the first model', () => {
    expect(hostDefaults(['gpt-5', 'claude-sonnet-4'])).toEqual({ patch: 'gpt-5', redesign: 'claude-sonnet-4', final: 'claude-sonnet-4' });
    expect(hostDefaults(['gpt-5'])).toEqual({ patch: 'gpt-5', redesign: 'gpt-5', final: 'gpt-5' });
  });
  it('picks nothing from nothing', () => {
    expect(hostDefaults([])).toEqual({ patch: '', redesign: '', final: '' });
  });
});
