// The seam for generation: the workspace asks a Generator for a scene's new result and knows nothing of how it is
// made (src/generate holds the one that talks to the endpoint). Without an endpoint no generator is set, and scenes
// that need a model stay out of date.
import type { SceneResult } from '@powerprompt/player';
import type { Document } from '@powerprompt/syntax';
import type { Way } from './updates';

/** The source and model the scene's current result was made from, which a patch edits from. */
export interface Basis {
  doc: Document;
  source: string;
}

export interface GenerateRequest {
  scene: string;
  way: Way;
  model: string;
  doc: Document;
  source: string;
  /** The scene's current result, which a patch edits. */
  current?: SceneResult;
  basis?: Basis;
  /** The model that judges a redesign's pictures. */
  critic: string;
  /** The user's general rules (settings), told to the model beside the talk's, chapter's and scene's looks. */
  rules?: string;
}

/** Which rule tiers a generation was told: the user's general rules, and the looks of the talk, chapter and scene. */
export interface RulesFed {
  general: boolean;
  talk: boolean;
  chapter: boolean;
  scene: boolean;
}

export interface Generated {
  result: SceneResult;
  /** null when a model of the run has no known price. */
  costUsd: number | null;
  /** Paid by a seat (Copilot in VS Code): no per-call price, `costUsd` is 0. */
  included?: boolean;
  ms: number;
  model: string;
  /** The critic's overall score of the result. */
  score?: number;
  fed?: RulesFed;
}

export interface Generator {
  /** Rejects with the endpoint's own message on failure, and with an AbortError once `signal` aborts. */
  run(req: GenerateRequest, signal: AbortSignal): Promise<Generated>;
}

export { listModels } from '../generate/endpoint';
