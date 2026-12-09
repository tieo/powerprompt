// The JSON model; crates/pp-syntax/src/model.rs and diff.rs are its source of truth.

export interface Range {
  /** 1-based line. */
  line: number;
  /** 1-based column in UTF-16 code units. */
  col: number;
  endLine: number;
  endCol: number;
  /** UTF-16 offsets into the source string, usable with `src.slice(start, end)`. */
  start: number;
  end: number;
}

export type Inline =
  | { t: 'text'; v: string }
  | { t: 'br' }
  | { t: 'par' }
  | { t: 'strong'; c: Inline[] }
  | { t: 'emph'; c: Inline[] }
  | { t: 'heading'; level: number; c: Inline[] }
  | { t: 'listItem'; c: Inline[] }
  | { t: 'enumItem'; n: number | null; c: Inline[] }
  | { t: 'termItem'; term: Inline[]; c: Inline[] }
  | { t: 'quote'; double: boolean }
  | { t: 'sym'; src: string; v: string }
  | { t: 'code'; v: string; lang: string | null }
  | { t: 'math'; v: string; block: boolean }
  | { t: 'link'; v: string }
  | { t: 'ref'; v: string };

export interface Words {
  plain: string;
  inline: Inline[];
}

export type Kind = 'state' | 'span' | 'text' | 'code' | 'notes' | 'table' | 'cell';

export interface Element {
  /** Its label (shared by the element in other scenes and states), or `<scene>/<kind><n>`. */
  id: string;
  label: string | null;
  kind: Kind;
  parent: string | null;
  /** 1-based step, null when shown in every step. */
  state: number | null;
  look: string | null;
  words: Words | null;
  lang: string | null;
  /** Column count of a table. */
  columns?: number;
  /** ms a `#state` lasts before the player moves on by itself (`after: "2s"`). */
  after?: number;
  range: Range;
}

export interface Chapter {
  id: string;
  label: string | null;
  look: string | null;
  lang: string | null;
  range: Range;
}

export interface Scene {
  id: string;
  label: string | null;
  look: string | null;
  lang: string | null;
  chapter: string | null;
  states: number;
  words: Words | null;
  elements: Element[];
  range: Range;
}

export interface Diagnostic {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  range: Range;
}

export interface Document {
  version: number;
  look: string | null;
  lang: string | null;
  chapters: Chapter[];
  scenes: Scene[];
  /** Element labels found in more than one scene. */
  carried: { id: string; scenes: string[] }[];
  nextScene: number;
  diagnostics: Diagnostic[];
}

export type Status = 'added' | 'removed' | 'changed';

export interface ElementChange {
  id: string;
  status: Status;
  words: boolean;
  look: boolean;
  structure: boolean;
  /** A state's `after:` changed; needs no model. */
  after: boolean;
}

export interface SceneChange extends ElementChange {
  lang: boolean;
  context: boolean;
  elements: ElementChange[];
}

export interface Diff {
  needsModel: boolean;
  regenerate: string[];
  file: { look: boolean; lang: boolean };
  scenes: SceneChange[];
}

/** Parses a source; pass the model of the previous version as `prev` so unlabeled scenes keep their ids. */
export function parse(src: string, prev?: Document | null): Document;
export function diff(oldDoc: Document, newDoc: Document): Diff;
