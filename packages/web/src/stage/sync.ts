// Keeps a player on the spot the editor asks for. Cursor moves come faster than the player's frame answers, so
// only the latest wanted spot counts: one move is in flight at a time and, when it lands on a spot that is no longer
// wanted, the next one follows. Words go through the player's update path, which keeps the mounted scene.
import type { Document } from '@powerprompt/syntax';
import { sameSpot, type Spot } from '../model/locate';

export interface Movable {
  go(scene: string, step: number): Promise<{ scene: string; step: number }>;
  update(doc: Document): Promise<unknown>;
}

export class StageSync {
  private target: Spot | null = null;
  private shown: Spot | null = null;
  private moving = false;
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

  show(spot: Spot | null): Promise<void> {
    this.target = spot;
    return this.pump();
  }

  /** The player moved by itself (a click on the stage, a timed step). */
  moved(spot: Spot) {
    this.shown = spot;
  }

  private async pump(): Promise<void> {
    if (this.moving) return;
    this.moving = true;
    const gen = ++this.gen;
    try {
      while (this.target && !sameSpot(this.shown, this.target) && gen === this.gen) {
        const want = this.target;
        let got: Spot;
        try {
          got = await this.player.go(want.scene, want.step);
        } catch (e) {
          console.error('stage move failed', want, e);
          return;
        }
        this.shown = { scene: got.scene, step: got.step };
        // The player could not land there (a scene without a result yet, a step count it clamps): stop asking.
        if (!sameSpot(this.shown, want) && sameSpot(this.target, want)) return;
      }
    } finally {
      if (gen === this.gen) this.moving = false;
    }
  }

  /** Drops what is in flight, for a new player. */
  reset() {
    this.gen++;
    this.moving = false;
    this.shown = null;
  }
}
