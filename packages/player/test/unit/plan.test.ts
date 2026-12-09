// R26 R30: one step per #state; moves stay within the presentation; timed steps count their own duration.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { duration, entryTime, entryAt, isForward, move, type Move, type Plan } from '../../src/core/plan.js';
import { makePlan } from '../../src/core/plan.js';
import { models } from './models.js';

const planArb = fc
  .array(fc.record({ steps: fc.integer({ min: 1, max: 6 }), timed: fc.array(fc.option(fc.integer({ min: 0, max: 5000 }), { nil: null }), { minLength: 6, maxLength: 6 }) }), { minLength: 1, maxLength: 6 })
  .map((ss): Plan => ({ settleMs: 60000, scenes: ss.map((s, i) => ({ id: `s${i}`, steps: s.steps, after: s.timed.slice(0, s.steps), stateIds: s.timed.slice(0, s.steps).map(() => null) })) }));

const moveArb: fc.Arbitrary<Move> = fc.oneof(
  fc.constant({ type: 'next' } as Move),
  fc.constant({ type: 'prev' } as Move),
  fc.constant({ type: 'first' } as Move),
  fc.constant({ type: 'last' } as Move),
  fc.record({ type: fc.constant('go' as const), scene: fc.integer({ min: -3, max: 9 }), step: fc.integer({ min: -3, max: 9 }) }),
);

describe('plan', () => {
  it('gives each scene one step per #state of the source', () => {
    for (const [, doc] of models) {
      const p = makePlan(doc);
      doc.scenes.forEach((s, i) => expect(p.scenes[i].steps).toBe(Math.max(1, s.states)));
    }
  });
  it('keeps every position within bounds under any moves', () => {
    fc.assert(
      fc.property(planArb, fc.array(moveArb, { maxLength: 60 }), (plan, moves) => {
        let p = { scene: 0, step: 0 };
        for (const m of moves) {
          const prev = p;
          p = move(plan, p, m);
          expect(p.scene).toBeGreaterThanOrEqual(0);
          expect(p.scene).toBeLessThan(plan.scenes.length);
          expect(p.step).toBeGreaterThanOrEqual(0);
          expect(p.step).toBeLessThan(plan.scenes[p.scene].steps);
          if (m.type === 'next' && (p.scene !== prev.scene || p.step !== prev.step)) {
            expect(isForward(plan, prev, p)).toBe(true);
            expect(move(plan, p, { type: 'prev' })).toEqual(prev);
          }
        }
      }),
    );
  });
  it('walks every step once from first to last by next', () => {
    fc.assert(
      fc.property(planArb, (plan) => {
        const total = plan.scenes.reduce((s, x) => s + x.steps, 0);
        let p = { scene: 0, step: 0 };
        let n = 1;
        for (;;) {
          const q = move(plan, p, { type: 'next' });
          if (q.scene === p.scene && q.step === p.step) break;
          p = q;
          n++;
        }
        expect(n).toBe(total);
        expect(p).toEqual(move(plan, p, { type: 'last' }));
      }),
    );
  });
  it('starts each step when the earlier ones have run their duration', () => {
    fc.assert(
      fc.property(planArb, (plan) => {
        plan.scenes.forEach((s, i) => {
          for (let k = 1; k < s.steps; k++) expect(entryTime(plan, i, k)).toBe(entryTime(plan, i, k - 1) + duration(plan, i, k - 1));
          expect(entryTime(plan, i, 0)).toBe(0);
        });
      }),
    );
  });
  it('reads timed states from the timing option and the parser field', () => {
    const doc = models.find(([f]) => f === 'sources-steps.json')![1];
    const st = doc.scenes[0].elements.find((e) => e.kind === 'state' && e.state === 2)!;
    expect(makePlan(doc, { [st.id]: 1500 }).scenes[0].after).toEqual([null, 1500, null]);
    const withField = structuredClone(doc);
    (withField.scenes[0].elements.find((e) => e.id === st.id) as unknown as { after: string }).after = '2.5s';
    expect(makePlan(withField).scenes[0].after).toEqual([null, 2500, null]);
  });
  it('picks the words of a carried element per step', () => {
    const es = [{ state: 1, w: 'a' }, { state: 3, w: 'c' }];
    expect(entryAt(es, 0).w).toBe('a');
    expect(entryAt(es, 1).w).toBe('a');
    expect(entryAt(es, 2).w).toBe('c');
  });
});
