// The steps a presentation has and how each input moves through them. Pure, so the frame and the tests share it.
import type { Document, Scene } from '@powerprompt/syntax';

export interface ScenePlan {
  id: string;
  steps: number;
  /** Per step: its duration in ms when it advances by itself, else null. */
  after: (number | null)[];
  /** Per step: the id of its `#state` element, when it has one. */
  stateIds: (string | null)[];
}

export interface Plan {
  scenes: ScenePlan[];
  settleMs: number;
}

export interface Pos {
  scene: number;
  step: number;
}

export type Move =
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'first' }
  | { type: 'last' }
  | { type: 'go'; scene: number; step: number };

/** A state element's own duration, once the parser reads `after:`; accepted as ms or as a Typst-like `"2.5s"`. */
function ownAfter(el: unknown): number | null {
  const v = (el as { after?: unknown } | null)?.after;
  if (typeof v === 'number' && v >= 0) return v;
  if (typeof v === 'string') {
    const m = /^\s*(\d+(?:\.\d+)?)\s*(ms|s)\s*$/.exec(v);
    if (m) return Number(m[1]) * (m[2] === 's' ? 1000 : 1);
  }
  return null;
}

export function scenePlan(scene: Scene, timing: Record<string, number> = {}): ScenePlan {
  const steps = Math.max(1, scene.states);
  const after: (number | null)[] = [];
  const stateIds: (string | null)[] = [];
  for (let k = 0; k < steps; k++) {
    const st = scene.elements.find((e) => e.kind === 'state' && e.state === k + 1) ?? null;
    stateIds.push(st ? st.id : null);
    const t = st && timing[st.id] != null ? timing[st.id] : timing[`${scene.id}#${k}`];
    after.push(t != null && t >= 0 ? t : ownAfter(st));
  }
  return { id: scene.id, steps, after, stateIds };
}

export function makePlan(doc: Document, timing: Record<string, number> = {}, settleMs = 60000): Plan {
  return { scenes: doc.scenes.map((s) => scenePlan(s, timing)), settleMs };
}

/** How long step k lasts when the player moves past it: its own duration, or the settle time. */
export function duration(plan: Plan, scene: number, step: number): number {
  return plan.scenes[scene]?.after[step] ?? plan.settleMs;
}

/** Scene time at which step k starts: every earlier step counted at its full duration. */
export function entryTime(plan: Plan, scene: number, step: number): number {
  let t = 0;
  for (let j = 0; j < step; j++) t += duration(plan, scene, j);
  return t;
}

export function clampPos(plan: Plan, p: Pos): Pos {
  const n = plan.scenes.length;
  if (n === 0) return { scene: 0, step: 0 };
  const scene = Math.max(0, Math.min(n - 1, Math.trunc(p.scene) || 0));
  const steps = plan.scenes[scene].steps;
  const step = Math.max(0, Math.min(steps - 1, Math.trunc(p.step) || 0));
  return { scene, step };
}

/** Where an input leads. Past the last step and before the first, the position stays. */
export function move(plan: Plan, p: Pos, m: Move): Pos {
  const n = plan.scenes.length;
  if (n === 0) return { scene: 0, step: 0 };
  switch (m.type) {
    case 'next':
      if (p.step + 1 < plan.scenes[p.scene].steps) return { scene: p.scene, step: p.step + 1 };
      if (p.scene + 1 < n) return { scene: p.scene + 1, step: 0 };
      return p;
    case 'prev':
      if (p.step > 0) return { scene: p.scene, step: p.step - 1 };
      if (p.scene > 0) return { scene: p.scene - 1, step: plan.scenes[p.scene - 1].steps - 1 };
      return p;
    case 'first':
      return { scene: 0, step: 0 };
    case 'last':
      return { scene: n - 1, step: plan.scenes[n - 1].steps - 1 };
    case 'go':
      return clampPos(plan, { scene: m.scene, step: m.step });
  }
}

/** Whether moving from a to b is the forward path a still replays: the next step, within a scene or into the next. */
export function isForward(plan: Plan, a: Pos, b: Pos): boolean {
  const n = move(plan, a, { type: 'next' });
  return (n.scene !== a.scene || n.step !== a.step) && n.scene === b.scene && n.step === b.step;
}

/** The words an element shows at a step: the entry for that step, else one shown in every step, else the last
 *  entry before it, else its first. A label carried through a scene's states has one entry per state. */
export function entryAt<T extends { state: number | null }>(entries: T[], step: number): T {
  const s = step + 1;
  return (
    entries.find((e) => e.state === s) ??
    entries.find((e) => e.state == null) ??
    [...entries].reverse().find((e) => e.state != null && e.state < s) ??
    entries[0]
  );
}
