// Keeps a player on the spot the editor asks for. Cursor moves come faster than the player's frame answers, so
// only the latest wanted spot counts: one move is in flight at a time and, when it lands on a spot that is no longer
// wanted, the next one follows. Words go through the player's update path, which keeps the mounted scene.
import type { Document } from '@powerprompt/syntax';
import { sameSpot, type Spot } from '../model/locate';

export interface Movable {
  go(scene: string, step: number, at?: number): Promise<{ scene: string; step: number }>;
  update(doc: Document): Promise<unknown>;
}

export class StageSync {
  private target: Spot | null = null;
  /** When the input that asked for the target happened (performance.timeOrigin + performance.now()). */
  private targetAt: number | undefined;
  private shown: Spot | null = null;
  private running: Promise<void> | null = null;
  private gen = 0;

  constructor(private player: Movable) {}

  /** The spot the player is on, as it last reported. */
  get spot() {
    return this.shown;
  }

  /** A new model; the player refills words in place or remounts when the scene's shape changed. */
  setDoc(doc: Document): Promise<unknown> {
    return this.player.update(doc);
  }

  /** Resolves once the player stands on the spot wanted last, or gave up on it. */
  show(spot: Spot | null, at?: number): Promise<void> {
    if (spot !== this.target) this.targetAt = at;
    this.target = spot;
    if (this.running) return this.running;
    const p: Promise<void> = this.pump().finally(() => {
      if (this.running === p) this.running = null;
    });
    this.running = p;
    return p;
  }

  /** The player moved by itself (a click on the stage, a timed step). */
  moved(spot: Spot) {
    this.shown = spot;
  }

  private async pump(): Promise<void> {
    const gen = ++this.gen;
    while (this.target && !sameSpot(this.shown, this.target) && gen === this.gen) {
      const want = this.target;
      let got: Spot;
      try {
        got = await this.player.go(want.scene, want.step, this.targetAt);
      } catch (e) {
        console.error('stage move failed', want, e);
        return;
      }
      if (gen !== this.gen) return;
      this.shown = { scene: got.scene, step: got.step };
      // The player could not land there (a scene without a result yet, a step count it clamps): stop asking.
      if (!sameSpot(this.shown, want) && sameSpot(this.target, want)) return;
    }
  }

  /** Drops what is in flight, for a new player. */
  reset() {
    this.gen++;
    this.running = null;
    this.shown = null;
  }
}
