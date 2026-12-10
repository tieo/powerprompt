// The scene's clock. Scene code sees only this clock: its timers fire at their due time on it, its frame callbacks
// get its time, so what a scene shows depends on the clock's value and never on when the browser happened to paint.

interface Timer {
  id: number;
  due: number;
  seq: number;
  fn: (...a: unknown[]) => void;
  args: unknown[];
  every: number | null;
}

export type Phase = 'timer' | 'frame';

export class VirtualTime {
  now = 0;
  private seq = 0;
  private nextId = 1;
  private timers = new Map<number, Timer>();
  private frames = new Map<number, FrameRequestCallback>();
  /** Called when a timer or frame callback throws. */
  onError: (e: unknown, phase: Phase) => void = () => {};
  /** Called after each timer callback, so styles changed by it get their animations stamped at its due time. */
  afterEach: () => void = () => {};

  reset(now = 0) {
    this.timers.clear();
    this.frames.clear();
    this.now = now;
  }

  setTimeout(fn: unknown, delay?: number, args: unknown[] = [], every = false): number {
    const id = this.nextId++;
    const d = Math.max(0, Number(delay) || 0);
    const f = typeof fn === 'function' ? (fn as Timer['fn']) : () => {};
    // An interval of 0 would never let the clock move; browsers clamp nested timers to 4 ms as well.
    this.timers.set(id, { id, due: this.now + d, seq: this.seq++, fn: f, args, every: every ? Math.max(4, d) : null });
    return id;
  }

  clear(id: unknown) {
    this.timers.delete(Number(id));
  }

  requestFrame(cb: FrameRequestCallback): number {
    const id = this.nextId++;
    this.frames.set(id, cb);
    return id;
  }

  cancelFrame(id: unknown) {
    this.frames.delete(Number(id));
  }

  get pendingTimers() {
    return this.timers.size;
  }

  get pendingFrames() {
    return this.frames.size;
  }

  /** When the earliest timer is due, or Infinity. */
  nextDue(): number {
    let due = Infinity;
    for (const t of this.timers.values()) if (t.due < due) due = t.due;
    return due;
  }

  private earliest(until: number): Timer | null {
    let best: Timer | null = null;
    for (const t of this.timers.values())
      if (t.due <= until && (!best || t.due < best.due || (t.due === best.due && t.seq < best.seq))) best = t;
    return best;
  }

  /**
   * Moves the clock to `target`, firing every timer due on the way in order of due time. At most `budget` callbacks
   * run; the rest of the due timers are dropped, which keeps a jump past a long stretch fast and is the same on
   * every replay. Returns how many were dropped.
   */
  advance(target: number, budget = 10000): number {
    if (target < this.now) target = this.now;
    let ran = 0;
    let dropped = 0;
    for (;;) {
      const t = this.earliest(target);
      if (!t) break;
      if (ran >= budget) {
        // Drop the overdue work: one-shot timers go, intervals move to their next due time after the target.
        if (t.every != null) t.due += Math.ceil((target - t.due + 1) / t.every) * t.every;
        else this.timers.delete(t.id);
        dropped++;
        continue;
      }
      this.now = t.due;
      if (t.every != null) {
        t.due += t.every;
        t.seq = this.seq++;
      } else this.timers.delete(t.id);
      ran++;
      try {
        t.fn(...t.args);
      } catch (e) {
        this.onError(e, 'timer');
      }
      this.afterEach();
    }
    this.now = target;
    return dropped;
  }

  /** Runs the frame callbacks registered so far, once, at the current time; ones they register wait for the next. */
  runFrames() {
    if (!this.frames.size) return;
    const cbs = [...this.frames.values()];
    this.frames.clear();
    for (const cb of cbs) {
      try {
        cb(this.now);
      } catch (e) {
        this.onError(e, 'frame');
      }
    }
  }
}
