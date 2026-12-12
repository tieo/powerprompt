// The stage always shows the scene and step under the cursor: random sequences of edits, cursor moves and clicks
// on the stage, with a player that answers each command after a random delay (in order, as the real player's queue
// does), end with the player on locate(model, cursor) every time things settle.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { Document } from '@powerprompt/syntax';
import { Store } from '../../src/app/store';
import { EXAMPLE } from '../../src/fixtures/example';
import { locate, offsetOf, stepCount, type Spot } from '../../src/model/locate';
import { StageSync } from '../../src/stage/sync';

/** A player that keeps its own model and position and applies commands in order, each after a scheduler turn. */
class FakePlayer {
  doc: Document;
  pos: Spot;
  private queue: Promise<unknown> = Promise.resolve();
  constructor(
    doc: Document,
    start: Spot,
    private s: fc.Scheduler,
  ) {
    this.doc = doc;
    this.pos = start;
  }
  private enqueue<T>(label: string, fn: () => T): Promise<T> {
    const p = this.queue.then(() => this.s.schedule(Promise.resolve(label)).then(fn));
    this.queue = p.catch(() => {});
    return p;
  }
  private clamp(scene: string | number, step: number): Spot {
    // Like the player: an unknown scene id lands on the first scene, a step past the end on the last step.
    const i = typeof scene === 'number' ? scene : this.doc.scenes.findIndex((x) => x.id === scene);
    const sc = this.doc.scenes[Math.max(0, i)];
    return { scene: sc.id, step: Math.max(0, Math.min(step, stepCount(sc) - 1)) };
  }
  go(scene: string, step: number) {
    return this.enqueue(`go ${scene} ${step}`, () => (this.pos = this.clamp(scene, step)));
  }
  update(doc: Document) {
    return this.enqueue('update', () => {
      const i = this.doc.scenes.findIndex((x) => x.id === this.pos.scene);
      this.doc = doc;
      this.pos = doc.scenes.some((x) => x.id === this.pos.scene) ? this.clamp(this.pos.scene, this.pos.step) : this.clamp(Math.min(i, doc.scenes.length - 1), 0);
    });
  }
  /** A click in the frame: the player moves on by itself and reports where it went. */
  click(): Promise<Spot> {
    return this.enqueue('click', () => {
      const i = this.doc.scenes.findIndex((x) => x.id === this.pos.scene);
      const sc = this.doc.scenes[i];
      if (this.pos.step + 1 < stepCount(sc)) this.pos = { scene: sc.id, step: this.pos.step + 1 };
      else if (i + 1 < this.doc.scenes.length) this.pos = { scene: this.doc.scenes[i + 1].id, step: 0 };
      return this.pos;
    });
  }
}

/** The workspace's wiring (stage/Stage.tsx useLive) without React: each store change sends the model, then the spot. */
function wire(store: Store, player: FakePlayer) {
  const sync = new StageSync(player);
  sync.moved(store.get().spot!);
  let sent = store.get().good;
  const pending: Promise<unknown>[] = [];
  const effect = () => {
    const { good } = store.get();
    const changed = sent !== good;
    sent = good;
    pending.push((async () => {
      if (changed) await sync.setDoc(good);
      await sync.show(store.get().spot);
    })());
  };
  store.subscribe(effect);
  const click = () =>
    pending.push(
      player.click().then((spot) => {
        sync.moved(spot);
        store.goTo(spot);
        return sync.show(store.get().spot);
      }),
    );
  return { click, settle: () => Promise.allSettled(pending) };
}

const SNIPPETS = ['x', ' word', '\n', '#state[New step]\n', '#scene[A new scene]\n', ']', '#state[', 'look: "red"', '"', '\n  #span(look: "blue")[w]\n'];

type Act = ({ kind: 'type'; at: number; text: string } | { kind: 'delete'; at: number; len: number } | { kind: 'move'; at: number } | { kind: 'click' }) & {
  /** How many of the player's answers land before the next input. */
  land: number;
};

const at = fc.double({ min: 0, max: 1, noNaN: true });
const land = fc.nat(3);
const act: fc.Arbitrary<Act> = fc.oneof(
  fc.record({ kind: fc.constant('type' as const), at, text: fc.constantFrom(...SNIPPETS), land }),
  fc.record({ kind: fc.constant('delete' as const), at, len: fc.integer({ min: 1, max: 40 }), land }),
  fc.record({ kind: fc.constant('move' as const), at, land }),
  fc.record({ kind: fc.constant('click' as const), land }),
);

describe('the stage follows the cursor', () => {
  it('maps in both directions across incomplete edits at different positions', () => {
    const store = new Store({ talk: EXAMPLE, fixture: {}, storage: null });
    const { source, good } = store.get();
    const prefix = '#box[unknown]\n';
    const target = { scene: 'truetime', step: 1 };
    const at = offsetOf(good, target)!;
    store.edit(prefix + source, prefix.length);
    const insert = source.indexOf('Wait out');
    const text = prefix + source.slice(0, insert) + prefix + source.slice(insert);
    store.edit(text, insert + 2 * prefix.length);
    expect(store.get().good).toBe(good);
    expect(store.get().spot).toEqual(target);
    store.goTo(target);
    expect(store.get().cursor).toBe(at + prefix.length);
    store.cursorAt(text.indexOf('Commit wait:'));
    expect(store.get().spot).toEqual({ scene: 'truetime', step: 2 });
    store.edit(source, at);
    expect(store.get().spot).toEqual(target);
    store.destroy();
  });

  it('shows the scene and step under the cursor whenever things settle', async () => {
    await fc.assert(
      fc.asyncProperty(fc.scheduler(), fc.array(act, { minLength: 1, maxLength: 25 }), async (s, acts) => {
        const store = new Store({ talk: EXAMPLE, fixture: { cursorLine: 155 }, storage: null });
        const player = new FakePlayer(store.get().good, store.get().spot!, s);
        const w = wire(store, player);
        let text = store.get().source;
        for (const a of acts) {
          if (a.kind === 'type') {
            const at = Math.floor(a.at * text.length);
            text = text.slice(0, at) + a.text + text.slice(at);
            store.edit(text, at + a.text.length);
          } else if (a.kind === 'delete') {
            const at = Math.floor(a.at * text.length);
            text = text.slice(0, at) + text.slice(at + a.len);
            store.edit(text, Math.min(at, text.length));
          } else if (a.kind === 'move') store.cursorAt(Math.floor(a.at * text.length));
          else if (store.get().good.scenes.length) w.click();
          for (let i = 0; i < a.land && s.count() > 0; i++) await s.waitOne();
        }
        let settled = false;
        void w.settle().then(() => (settled = true));
        while (!settled) {
          await s.waitAll();
          await new Promise((r) => setTimeout(r, 0));
        }
        const { good, cursor, source, errors, spot } = store.get();
        if (!good.scenes.length) return;
        // Invalid text has different offsets from the model. The player follows the mapped spot.
        if (!errors.length) expect(spot).toEqual(locate(good, cursor, source));
        expect(player.pos).toEqual(spot);
        store.destroy();
      }),
      { numRuns: 200 },
    );
  }, 120_000);
});
