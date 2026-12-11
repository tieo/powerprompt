import { describe, expect, it } from 'vitest';
import { idle, round, step, type Policy, type Updates } from '../../src/model/updates';

const on: Policy = { auto: true, underLimit: true, canGenerate: true, delayMs: 2000, model: 'm', redesignModel: 'r' };

describe('updates', () => {
  it('starts a run 2 s after the last edit', () => {
    let s: Updates = step(idle, { type: 'edited', stale: ['a'], cause: 'look', now: 0 }, on).state;
    expect(step(s, { type: 'tick', now: 1999 }, on).start).toEqual([]);
    // Typing again elsewhere holds it back.
    s = step(s, { type: 'edited', stale: [], cause: 'words', now: 1500 }, on).state;
    expect(step(s, { type: 'tick', now: 2500 }, on).start).toEqual([]);
    const r = step(s, { type: 'tick', now: 3500 }, on);
    expect(r.start).toEqual([{ id: 'a', way: 'patch', model: 'm' }]);
    expect(r.state.scenes.a.phase).toBe('running');
  });

  it('gives a scene without a design its first design with the redesign model, never a patch', () => {
    const p: Policy = { ...on, designed: (id) => id !== 'new' };
    const s = step(idle, { type: 'edited', stale: ['old', 'new'], cause: 'Chapter 1 look', now: 0 }, p).state;
    expect(step(s, { type: 'tick', now: 2000 }, p).start).toEqual([
      { id: 'old', way: 'patch', model: 'm' },
      { id: 'new', way: 'redesign', model: 'r' },
    ]);
    // Update now on such a scene designs it too.
    expect(step(s, { type: 'update-now', ids: ['new'], now: 0, way: 'patch' }, p).start).toEqual([{ id: 'new', way: 'redesign', model: 'r' }]);
  });

  it('runs a resumed patch again on a scene with nothing pending, which a plain patch skips', () => {
    expect(step(idle, { type: 'update-now', ids: ['a'], now: 0, way: 'patch' }, on).start).toEqual([]);
    expect(step(idle, { type: 'update-now', ids: ['a'], now: 0, way: 'patch', resume: true }, on).start).toEqual([{ id: 'a', way: 'patch', model: 'm' }]);
  });

  it('cancels a running scene typed in again and restarts it later', () => {
    let s = step(idle, { type: 'edited', stale: ['a'], cause: 'look', now: 0 }, on).state;
    s = step(s, { type: 'tick', now: 2000 }, on).state;
    const r = step(s, { type: 'edited', stale: ['a'], cause: 'look', now: 3000 }, on);
    expect(r.abort).toEqual(['a']);
    expect(r.state.scenes.a).toEqual({ phase: 'stale', due: 5000, restarted: true });
    // The aborted run answering late changes nothing.
    expect(step(r.state, { type: 'finished', id: 'a', now: 3100 }, on).state).toBe(r.state);
  });

  it('waits for Update when automatic updates are off, over the limit or without an endpoint', () => {
    for (const p of [{ ...on, auto: false }, { ...on, underLimit: false }, { ...on, canGenerate: false }]) {
      const s = step(idle, { type: 'edited', stale: ['a'], cause: 'look', now: 0 }, p).state;
      expect(s.scenes.a).toEqual({ phase: 'stale', due: null, restarted: false });
      expect(step(s, { type: 'tick', now: 10_000 }, p).start).toEqual([]);
    }
    const s = step(idle, { type: 'edited', stale: ['a', 'b'], cause: 'look', now: 0 }, { ...on, underLimit: false }).state;
    expect(step(s, { type: 'update-now', ids: ['a', 'b'], now: 1 }, on).start.map((x) => x.id)).toEqual(['a', 'b']);
    // A redesign by hand runs on a scene that needed nothing, with the redesign model.
    expect(step(idle, { type: 'update-now', ids: ['c'], now: 1, way: 'redesign' }, on).start).toEqual([{ id: 'c', way: 'redesign', model: 'r' }]);
    // A model picked for one run overrides the action's model for that run only.
    expect(step(idle, { type: 'update-now', ids: ['c'], now: 1, way: 'redesign', model: 'x' }, on).start).toEqual([{ id: 'c', way: 'redesign', model: 'x' }]);
  });

  it('keeps the failure with the endpoint message and counts the round', () => {
    let s = step(idle, { type: 'edited', stale: ['a', 'b', 'c'], cause: 'Chapter 3 look', now: 0 }, on).state;
    s = step(s, { type: 'tick', now: 2000 }, on).state;
    s = step(s, { type: 'finished', id: 'a', now: 3000 }, on).state;
    s = step(s, { type: 'failed', id: 'b', message: '429 rate limit', now: 3000 }, on).state;
    expect(s.scenes.b).toEqual({ phase: 'failed', message: '429 rate limit', at: 3000 });
    expect(round(s, ['a', 'x', 'b', 'c'])).toEqual({ ids: ['a', 'b', 'c'], done: 1, busy: true });
    expect(s.cause).toBe('Chapter 3 look');
  });

  it('forgets removed scenes and aborts their runs', () => {
    let s = step(idle, { type: 'edited', stale: ['a'], cause: 'look', now: 0 }, on).state;
    s = step(s, { type: 'tick', now: 2000 }, on).state;
    const r = step(s, { type: 'removed', ids: ['a'] }, on);
    expect(r.abort).toEqual(['a']);
    expect(r.state).toEqual(idle);
  });
});
