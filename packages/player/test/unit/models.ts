// The parsed models of every source the tests know: the bench talks and scenes, the examples and the test sources.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Document } from '@powerprompt/syntax';

const dir = join(import.meta.dirname, '../fixtures/models');
export const models: [string, Document][] = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => [f, JSON.parse(readFileSync(join(dir, f), 'utf8')) as Document]);

export function* wordElements() {
  for (const [file, doc] of models)
    for (const s of doc.scenes)
      for (const e of s.elements)
        if (e.words && e.kind !== 'notes') yield { file, doc, scene: s, e, lang: e.lang ?? s.lang ?? doc.lang };
}
