// The app's own steps, as Sentry breadcrumbs: edits, moves on the stage, screens and overlays, update rounds, folder
// sync states and layout readings. Kept here rather than in the SDK, so the steps before it loaded count too.

export interface Crumb {
  /** Seconds since the epoch, as Sentry has it. */
  timestamp: number;
  category: string;
  message?: string;
  data?: Record<string, unknown>;
  level?: 'info' | 'warning' | 'error';
}

export class Trail {
  private items: Crumb[] = [];
  constructor(private max: number) {}

  add(c: Omit<Crumb, 'timestamp'>) {
    this.items.push({ timestamp: Date.now() / 1000, ...c });
    if (this.items.length > this.max) this.items.splice(0, this.items.length - this.max);
  }

  /** Replaces the last step where it is of the same category and younger than `ms`: a burst of typing is one step. */
  merge(c: Omit<Crumb, 'timestamp'>, ms: number) {
    const last = this.items[this.items.length - 1];
    if (last && last.category === c.category && Date.now() / 1000 - last.timestamp < ms / 1000) {
      const n = Number(last.data?.count ?? 1) + 1;
      this.items[this.items.length - 1] = { ...c, timestamp: Date.now() / 1000, data: { ...c.data, count: n } };
      return;
    }
    this.add(c);
  }

  all(): Crumb[] {
    return this.items.slice();
  }
}

/** This trail and the SDK's own breadcrumbs (clicks, console, fetch) by time, the last `max`. */
export function mergeCrumbs<T extends { timestamp?: number }>(ours: Crumb[], theirs: T[], max: number): (Crumb | T)[] {
  return [...ours, ...theirs].sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0)).slice(-max);
}
