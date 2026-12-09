// The scene's clock: timers fire in due order, and how the clock gets to a time (one jump or many frames) never
// changes what the timers did, which is what makes a still equal the live frame.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { VirtualTime } from '../../src/core/vtime.js';

type Op = { kind: 'timeout' | 'interval'; delay: number; nested: number };

function scenario(ops: Op[], stops: number[]) {
  const vt = new VirtualTime();
  const log: string[] = [];
  ops.forEach((op, i) => {
    const fire = (n: number) => () => {
      log.push(`${i}@${vt.now}`);
      if (n > 0) vt.setTimeout(fire(n - 1), op.delay);
    };
    if (op.kind === 'interval') {
      let c = 0;
      const id = vt.setTimeout(() => {
        log.push(`${i}i@${vt.now}`);
        if (++c > 5) vt.clear(id);
      }, op.delay, [], true);
    } else vt.setTimeout(fire(op.nested), op.delay);
  });
  for (const s of stops) vt.advance(s);
  return log;
}

describe('virtual time', () => {
  it('fires timers in due order, same-due in order of scheduling', () => {
    const vt = new VirtualTime();
    const log: number[] = [];
    vt.setTimeout(() => log.push(2), 20);
    vt.setTimeout(() => log.push(1), 10);
    vt.setTimeout(() => log.push(3), 20);
    vt.advance(100);
    expect(log).toEqual([1, 2, 3]);
    expect(vt.now).toBe(100);
  });
  it('gives the same timer history for one jump as for many small steps', () => {
    const opArb = fc.record({ kind: fc.constantFrom('timeout' as const, 'interval' as const), delay: fc.integer({ min: 0, max: 400 }), nested: fc.integer({ min: 0, max: 4 }) });
    fc.assert(
      fc.property(fc.array(opArb, { maxLength: 12 }), fc.array(fc.integer({ min: 1, max: 300 }), { minLength: 1, maxLength: 30 }), (ops, gaps) => {
        const end = gaps.reduce((a, b) => a + b, 0);
        let t = 0;
        const stops = gaps.map((g) => (t += g));
        expect(scenario(ops, stops)).toEqual(scenario(ops, [end]));
      }),
    );
  });
  it('drops work beyond its budget the same way on every run and still reaches the target', () => {
    const run = () => {
      const vt = new VirtualTime();
      let n = 0;
      vt.setTimeout(() => n++, 0, [], true);
      const dropped = vt.advance(100000, 50);
      return { n, dropped, now: vt.now };
    };
    expect(run()).toEqual(run());
    expect(run().n).toBe(50);
    expect(run().now).toBe(100000);
  });
  it('runs frame callbacks once per frame with the clock time', () => {
    const vt = new VirtualTime();
    const seen: number[] = [];
    const loop = (t: number) => {
      seen.push(t);
      vt.requestFrame(loop);
    };
    vt.requestFrame(loop);
    vt.advance(16);
    vt.runFrames();
    vt.advance(1000);
    vt.runFrames();
    expect(seen).toEqual([16, 1000]);
  });
  it('reports a throwing callback and goes on', () => {
    const vt = new VirtualTime();
    const errs: unknown[] = [];
    vt.onError = (e) => errs.push(e);
    let ok = false;
    vt.setTimeout(() => {
      throw new Error('x');
    }, 1);
    vt.setTimeout(() => (ok = true), 2);
    vt.advance(10);
    expect(errs.length).toBe(1);
    expect(ok).toBe(true);
  });
});
