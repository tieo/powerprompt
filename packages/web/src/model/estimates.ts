// What a run costs and takes, estimated from the runs a talk has had per way and model. A model without runs of a
// way has no estimate; the UI says so rather than guessing.
import { duration, money } from './format';

export interface Run {
  scene: string;
  way: 'swap' | 'patch' | 'redesign';
  model: string;
  costUsd: number;
  ms: number;
}

export interface Estimate {
  n: number;
  usd: [number, number];
  ms: [number, number];
}

export function estimate(runs: Run[], way: 'patch' | 'redesign', model: string): Estimate | null {
  const r = runs.filter((x) => x.way === way && x.model === model);
  if (!r.length) return null;
  const usd = r.map((x) => x.costUsd).sort((a, b) => a - b);
  const ms = r.map((x) => x.ms).sort((a, b) => a - b);
  // The middle 80 % of runs: one runaway run would otherwise set the range.
  const q = (a: number[], f: number) => a[Math.min(a.length - 1, Math.max(0, Math.round(f * (a.length - 1))))];
  return { n: r.length, usd: [q(usd, 0.1), q(usd, 0.9)], ms: [q(ms, 0.1), q(ms, 0.9)] };
}

/** "~$0.003 · ~10 s" for a tight range, "$0.17 to $0.30 · 2.5 to 6 min" for a wide one; `times` scales to n scenes. */
export function estimateText(e: Estimate, times = 1): string {
  const [ua, ub] = e.usd.map((v) => v * times);
  const [ma, mb] = e.ms;
  const cost = ub <= ua * 1.5 ? money((ua + ub) / 2, true) : `${money(ua)} to ${money(ub)}`;
  const time = mb <= ma * 1.5 ? `~${duration((ma + mb) / 2)}` : span(duration(ma), duration(mb));
  return `${cost} · ${time}`;
}

/** "2.5 to 6 min" when both ends share their unit, else "40 s to 2 min". */
function span(a: string, b: string): string {
  const unit = (x: string) => x.split(' ')[1];
  return unit(a) === unit(b) ? `${a.split(' ')[0]} to ${b}` : `${a} to ${b}`;
}
