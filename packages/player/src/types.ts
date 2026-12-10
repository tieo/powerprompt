// The data the player takes and the events it sends, shared by the host side and the frame.
import type { Document, Element, Scene, Words } from '@powerprompt/syntax';

export type { Document, Element, Scene, Words };

/**
 * What the model returns for one scene. The model writes the scene's markup, styles and code freely; every element
 * that shows words carries `data-pp="<element id>"` (or `id="<element id>"`) and stays empty, since the player fills it.
 */
export interface SceneResult {
  /** Markup inside the scene root. */
  html: string;
  /** Stylesheet; the scene root is `#<scene id>` and carries `data-step="<k>"`, k from 0. */
  css?: string;
  /** Body of `function (root, pp)`, run once after the words are filled. */
  js?: string;
  /** Libraries to load first, by name, from the sources the host passes in `libs`. */
  libs?: string[];
  /** The step count the model designed for; the player always takes the source's `#state` count. */
  steps?: number;
  /** Steps within the scene run inside a view transition unless this is false. */
  viewTransition?: boolean;
}

export type TransitionMode = 'auto' | 'view' | 'flip' | 'none';

export interface PlayerOptions {
  /** The parsed source, as `@powerprompt/syntax` returns it. */
  doc: Document;
  /** One generated result per scene id. A scene without one shows its words unstyled and reports it. */
  results: Record<string, SceneResult>;
  /** Library sources by name (`gsap`, `Flip`, `flubber`), evaluated in the frame when a scene asks for them. */
  libs?: Record<string, string>;
  /** Stage size in CSS pixels; the stage is scaled to fit the frame. Default 1280 by 720. */
  size?: { width: number; height: number };
  /** How long an untimed state counts as lasting when the player moves past it. Default 60000 ms. */
  settleMs?: number;
  /** How carried elements and steps are handed over. `auto`: View Transitions where available, else FLIP. */
  transition?: TransitionMode;
  /** Duration of the FLIP hand-over in ms. Default 400. */
  flipMs?: number;
  /** Duration of a view-transition move to another scene, back or by a jump, in ms: carried elements morph, the rest
   *  crossfades. Default 700. */
  moveMs?: number;
  /** Whether the clock runs from the start. Default true. */
  playing?: boolean;
  /** A URL serving `frameHtml()`; the frame loads from there in place of srcdoc. */
  frameUrl?: string;
  /** Bind next and previous keys on the host document too, for hosts where the frame has no focus. Default true. */
  keys?: boolean;
  /** Where to start. Default the first step of the first scene. */
  start?: { scene: string | number; step?: number };
}

export type Status = 'ok' | 'unknown';

export interface Position {
  scene: string;
  sceneIndex: number;
  scenes: number;
  /** 0-based step; step k shows the (k+1)th `#state`. */
  step: number;
  steps: number;
  /** ms since the state started, on the player's clock. */
  t: number;
  playing: boolean;
  /** `unknown` once the scene's code threw: what is shown may not be what was designed. */
  status: Status;
}

export type Cause = 'key' | 'click' | 'api' | 'timer' | 'load';

export interface StateEvent extends Position {
  cause: Cause;
  /** From the input event to the first frame painted after the step, for key and click steps. */
  latencyMs?: number;
  /** From the input event (or the moment a timed step ran out) to the step being in the document. */
  appliedMs?: number;
  /** Time spent running the left step to its end, and building the new step, in ms. */
  settleMs?: number;
  workMs?: number;
}

export interface FaultEvent {
  scene: string;
  step: number;
  /** Where the scene's code threw: `mount`, `step`, `frame`, `timer`, `patch`, `lib`. */
  phase: string;
  message: string;
  stack?: string;
}

export type WarningKind =
  | 'words-overwritten'
  | 'missing-element'
  | 'missing-result'
  | 'missing-lib'
  | 'step-count'
  | 'view-transition-skipped'
  | 'css-content'
  | 'external-load'
  | 'timer-budget';

export interface WarningEvent {
  kind: WarningKind;
  scene: string;
  element?: string;
  detail?: string;
}

export interface PlayerEvents {
  state: StateEvent;
  fault: FaultEvent;
  warning: WarningEvent;
}

/** One word element as shown, for checks. */
export interface WordsReadback {
  id: string;
  /** The words the source holds for the current step. */
  plain: string;
  /** The lines the player put in, smart quotes set. */
  expected: string[];
  /** The lines the element shows now. */
  shown: string[];
  exact: boolean;
  /** A count (`pp.count`) is under way: `shown` holds its current numbers, which end on `expected`. */
  counting: boolean;
  /** Whether the scene draws these words as geometry (`pp.geometry`). */
  drawn: boolean;
}

export interface DrawingCheck {
  id: string;
  /** The exact words. */
  text: string;
  /** The letters the drawing shows best, one per letter of the words. */
  read: string;
  /** Per letter: overlap with the expected letter (0 to 1), and its lead over the best other letter. */
  glyphs: { ch: string; read: string; overlap: number; margin: number }[];
  score: number;
  pass: boolean;
  reason?: string;
}

export interface Inspection {
  position: Position;
  words: WordsReadback[];
  /** Word elements in the document that belong to no element of the current scene, and scene roots beyond one. */
  orphans: string[];
  roots: number;
  faults: number;
}

/** A word element of the current step on the stage, in stage pixels. */
export interface WordBox {
  id: string;
  box: { x: number; y: number; w: number; h: number };
  /** Letters (lines for code) the element shows, and how many of them are more than half hidden by the stage's edge
   *  or by a clipping ancestor. */
  letters: number;
  cut: number;
  /** Visible at this step: displayed, not hidden, not transparent. */
  shown: boolean;
}

export interface Measurement {
  position: Position;
  words: WordBox[];
  faults: number;
}
