// Live sync of a talk with its folder: what a read of <name>.typ means, and what a failure of the folder is, as
// plain functions of what was last synced, what the editor shows and what the file holds.

export type SyncPhase = 'synced' | 'writing' | 'conflict' | 'reconnect' | 'failed';
/** Why writes to the folder stopped: no permission, the .typ deleted, the folder itself gone, or anything else. */
export type Failure = 'denied' | 'file-gone' | 'folder-gone' | 'error';

export interface FolderLink {
  /** The folder's own name. */
  folder: string;
  phase: SyncPhase;
  /** When the folder last took a write or was found in sync, epoch ms. */
  at: number | null;
  failure?: Failure;
  /** The browser's own message for the failure. */
  message?: string;
  /** In conflict: lines changed since the last sync, in the file and in the editor. */
  conflict?: { file: Lines; editor: Lines };
}

export interface Lines {
  added: number;
  removed: number;
}

/**
 * What the file's text means against the text last synced (`base`, absent before the first sync) and the editor's:
 * `same` nothing to do, `write` the editor has changes the file lacks, `take` the file has changes the editor lacks,
 * `conflict` both changed.
 */
export function reconcile(base: string | undefined, editor: string, file: string): 'same' | 'write' | 'take' | 'conflict' {
  if (file === editor) return 'same';
  if (base === undefined) return 'conflict';
  if (file === base) return 'write';
  if (editor === base) return 'take';
  return 'conflict';
}

/** Lines added and removed from `a` to `b`, counting what lies between their common first and last lines. */
export function changedLines(a: string, b: string): Lines {
  const x = a.split('\n');
  const y = b.split('\n');
  let i = 0;
  while (i < x.length && i < y.length && x[i] === y[i]) i++;
  let j = 0;
  while (j < x.length - i && j < y.length - i && x[x.length - 1 - j] === y[y.length - 1 - j]) j++;
  return { added: y.length - i - j, removed: x.length - i - j };
}

/** A DOMException's name, which is what the File System Access API reports a cause with. */
export function failureOf(e: unknown): { failure: Failure; message: string } {
  const name = (e as { name?: string })?.name ?? '';
  const message = e instanceof Error || (e as { message?: string })?.message ? String((e as Error).message) : String(e);
  if (name === 'NotAllowedError' || name === 'SecurityError') return { failure: 'denied', message };
  if (name === 'NotFoundError') return { failure: 'file-gone', message };
  return { failure: 'error', message };
}

/** The smallest single replacement turning `a` into `b`, so a cursor outside it keeps its place. */
export function replacement(a: string, b: string): { from: number; to: number; insert: string } | null {
  if (a === b) return null;
  let i = 0;
  const n = Math.min(a.length, b.length);
  while (i < n && a.charCodeAt(i) === b.charCodeAt(i)) i++;
  let j = 0;
  while (j < n - i && a.charCodeAt(a.length - 1 - j) === b.charCodeAt(b.length - 1 - j)) j++;
  return { from: i, to: a.length - j, insert: b.slice(i, b.length - j) };
}
