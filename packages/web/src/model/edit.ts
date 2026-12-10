// What an edit of the source needs, decided from the parser's diff: words go to the stage through the player at
// once, a change a model has to design marks its scenes out of date, and a source that does not parse changes
// nothing but its error marks.
import type { Diagnostic, Diff, Document } from '@powerprompt/syntax';

export type EditNeed =
  /** The source does not parse; the last good model stays on stage and nothing goes to a model. */
  | { kind: 'parse-error'; errors: Diagnostic[] }
  /** Nothing anyone sees changed (whitespace, a comment). */
  | { kind: 'none'; doc: Document }
  /** The player takes the new model as it is: words, step durations, scenes removed or moved. */
  | { kind: 'swap'; doc: Document; stale: [] }
  /** These scenes need a model; the rest of the change is swapped in as above. */
  | { kind: 'model'; doc: Document; stale: string[] };

export const errorsOf = (doc: Document) => doc.diagnostics.filter((d) => d.severity === 'error');

export function needOf(next: Document, d: Diff | null): EditNeed {
  const errors = errorsOf(next);
  if (errors.length) return { kind: 'parse-error', errors };
  if (!d) return { kind: 'swap', doc: next, stale: [] };
  if (d.regenerate.length) return { kind: 'model', doc: next, stale: [...d.regenerate] };
  if (!d.scenes.length && !d.file.look && !d.file.lang) return { kind: 'none', doc: next };
  return { kind: 'swap', doc: next, stale: [] };
}
