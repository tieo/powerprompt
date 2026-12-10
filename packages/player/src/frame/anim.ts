// Puts every running animation on the player's clock: CSS animations, CSS transitions, Web Animations and the view
// transition's own. Each is paused and its time set from the clock, counted from the moment the clock first saw it,
// so a still at any time shows exactly what the live run shows at that time. While the clock runs live, a view
// transition's animations play on the browser's compositor instead, from the same start: they run on real time as
// the clock does, and keep moving while the main thread is busy (the host page building thumbnails, a scene
// mounting); pausing takes them back onto the clock at the time they reached.

const isViewTransition = (a: Animation) => {
  const p = (a.effect as KeyframeEffect | null)?.pseudoElement;
  return typeof p === 'string' && p.startsWith('::view-transition');
};

export class Clocked {
  private births = new WeakMap<Animation, number>();
  /** Clock time at which the running view transition's update ran; its animations count from there. */
  viewTransitionAt = 0;

  /** `live`: whether the clock runs on real time now. */
  constructor(
    private doc: globalThis.Document,
    private live: () => boolean = () => false,
  ) {}

  /** Live: sets the view transition's animations, which run on the compositor, to the clock's `now`, keeping them
   *  running. Called once they exist (the transition is ready), so a move shows the time since its input in the
   *  first frame it paints. */
  align(now: number) {
    if (!this.live()) return;
    for (const a of this.doc.getAnimations()) {
      const b = this.births.get(a);
      if (b === undefined || !isViewTransition(a)) continue;
      const ct = Math.max(0, now - b);
      if (a.currentTime !== ct) a.currentTime = ct;
    }
  }

  /** Stamps animations not seen before with `now` and sets every animation's time. */
  sync(now: number) {
    const live = this.live();
    for (const a of this.doc.getAnimations()) {
      const vt = isViewTransition(a);
      let b = this.births.get(a);
      if (b === undefined) {
        b = vt ? this.viewTransitionAt : now;
        this.births.set(a, b);
      }
      if (vt && live) {
        if (a.playState === 'paused') a.play();
        continue;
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
