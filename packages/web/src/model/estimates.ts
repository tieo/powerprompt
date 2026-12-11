// What a run costs and takes, estimated from the runs a talk has had per way and model, else from the measured seed
// values in seed-estimates.json. A model with neither has no estimate; the UI says so rather than guessing.
import { duration, money, resolvedId } from './format';
import seed from './seed-estimates.json';
import type { Pricing } from '../host';

export interface Run {
  scene: string;
  way: 'swap' | 'patch' | 'redesign';
  model: string;
  /** null when the run's model has no known price. */
  costUsd: number | null;
  /** Paid by a seat: no per-call price, `costUsd` is 0. */
  included?: boolean;
  ms: number;
}

export interface Estimate {
  n: number;
  usd: [number, number];
  ms: [number, number];
}

type Range2 = { usd: number[]; ms: number[] };
const SEED = seed.perScene as Record<'patch' | 'redesign', Record<string, Range2 | undefined>>;

export function estimate(runs: Run[], way: 'patch' | 'redesign', model: string): Estimate | null {
  const r = runs.filter((x): x is Run & { costUsd: number } => x.way === way && x.model === model && x.costUsd != null);
  if (!r.length) {
    // A Claude Code alias is priced and timed as the model it last ran as.
    const m = SEED[way][model] ?? SEED[way][resolvedId(model)];
    return m ? { n: 0, usd: [m.usd[0], m.usd[1]], ms: [m.ms[0], m.ms[1]] } : null;
  }
  const usd = r.map((x) => x.costUsd).sort((a, b) => a - b);
  const ms = r.map((x) => x.ms).sort((a, b) => a - b);
  // The middle 80 % of runs: one runaway run would otherwise set the range.
  const q = (a: number[], f: number) => a[Math.min(a.length - 1, Math.max(0, Math.round(f * (a.length - 1))))];
  return { n: r.length, usd: [q(usd, 0.1), q(usd, 0.9)], ms: [q(ms, 0.1), q(ms, 0.9)] };
}

/** Where an estimate comes from: the talk's own runs ("12 runs"), else the measured seed values ("typical"). */
export function basis(e: Estimate): string {
  return e.n ? `${e.n} ${e.n === 1 ? 'run' : 'runs'}` : 'typical';
}

/** "~$0.003 · ~10 s" for a range within 10 %, "$0.17 to $0.30 · 2.5 to 6 min" for a wide one, the time alone on a seat; `times` scales the cost to n scenes. */
export function estimateText(e: Estimate, times = 1, pricing: Pricing = 'metered'): string {
  const [ua, ub] = e.usd.map((v) => v * times);
  const [ma, mb] = e.ms;
  const time = mb <= ma * 1.1 ? `~${duration((ma + mb) / 2)}` : span(duration(ma), duration(mb));
  // A seat has no price per run: its estimate is the time alone.
  if (pricing === 'included') return time;
  const cost = ub <= ua * 1.1 ? money((ua + ub) / 2, true) : `${money(ua)} to ${money(ub)}`;
  return `${cost} · ${time}`;
}

/** "2.5 to 6 min" when both ends share their unit, else "40 s to 2 min". */
function span(a: string, b: string): string {
  const unit = (x: string) => x.split(' ')[1];
  return unit(a) === unit(b) ? `${a.split(' ')[0]} to ${b}` : `${a} to ${b}`;
}

/**
 * A final generation of `scenes` scenes: the talk's own redesign runs scaled to its scene count, else the measured
 * whole-talk cost scaled the same way; null without either.
 */
export function talkEstimate(runs: Run[], model: string, scenes: number, pricing: Pricing = 'metered'): string | null {
  if (pricing === 'included') return 'included';
  const own = runs.filter((x): x is Run & { costUsd: number } => x.way === 'redesign' && x.model === model && x.costUsd != null);
  if (own.length) return `${money((own.reduce((a, x) => a + x.costUsd, 0) / own.length) * scenes, true)} a talk · ${own.length} ${own.length === 1 ? 'run' : 'runs'}`;
  const usd = (seed.talk.usd as Record<string, number | undefined>)[model];
  return usd == null ? null : `${money((usd * scenes) / seed.talk.scenes, true)} a talk · typical`;
}

/** A cost as the UI shows it: "included" where a seat pays, "cost unknown" without a price, else the amount. */
export function costText(usd: number | null | undefined, pricing: Pricing, approx = false): string {
  if (pricing === 'included') return 'included';
  return usd == null ? 'cost unknown' : money(usd, approx);
}
