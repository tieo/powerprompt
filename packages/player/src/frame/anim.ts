// Puts every running animation on the player's clock: CSS animations, CSS transitions, Web Animations and the view
// transition's own. Each is paused and its time set from the clock, counted from the moment the clock first saw it,
// so a still at any time shows exactly what the live run shows at that time.

const isViewTransition = (a: Animation) => {
  const p = (a.effect as KeyframeEffect | null)?.pseudoElement;
  return typeof p === 'string' && p.startsWith('::view-transition');
};

export class Clocked {
  private births = new WeakMap<Animation, number>();
  /** Clock time at which the running view transition's update ran; its animations count from there. */
  viewTransitionAt = 0;

  constructor(private doc: globalThis.Document) {}

  /** Stamps animations not seen before with `now` and sets every animation's time. */
  sync(now: number) {
    for (const a of this.doc.getAnimations()) {
      let b = this.births.get(a);
      if (b === undefined) {
        b = isViewTransition(a) ? this.viewTransitionAt : now;
        this.births.set(a, b);
      }
      const ct = Math.max(0, now - b);
      const end = a.effect?.getComputedTiming().endTime;
      // Past its end an animation finishes, so a view transition ends and its snapshots leave the screen.
      if (typeof end === 'number' && Number.isFinite(end) && ct >= end) {
        if (a.playState !== 'finished') a.finish();
        continue;
      }
      if (a.playState !== 'paused') a.pause();
      if (a.currentTime !== ct) {
        try {
          a.currentTime = ct;
        } catch {
          // An animation removed by the style change this read triggered has no time left to set.
        }
      }
    }
  }
}
