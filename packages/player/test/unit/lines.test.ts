// R1 words: what the player shows is the source's words, line for line; only quote marks take their glyph.
import { describe, expect, it } from 'vitest';
import { expectedLines } from '../../src/core/lines.js';
import { wordElements } from './models.js';

// Quote nodes rendered as the ASCII marks the source typed, so the result compares with `plain`.
const ASCII: [string, string, string, string] = ['"', '"', "'", "'"];

describe('lines', () => {
  const all = [...wordElements()];
  it('covers many real elements', () => expect(all.length).toBeGreaterThan(300));
  it('equal the plain words of every element of every source', () => {
    const bad: string[] = [];
    for (const { file, e, lang } of all) {
      const got = expectedLines(e.words!, e.kind, lang, ASCII).join('\n');
      if (got !== e.words!.plain) bad.push(`${file} ${e.id}: ${JSON.stringify(got)} != ${JSON.stringify(e.words!.plain)}`);
    }
    expect(bad).toEqual([]);
  });
  it('sets quotes by language and position', () => {
    const w = { plain: '"a" b', inline: [{ t: 'quote', double: true }, { t: 'text', v: 'a' }, { t: 'quote', double: true }, { t: 'text', v: ' b' }] } as never;
    expect(expectedLines(w, 'text', 'de')).toEqual(['„a“ b']);
    expect(expectedLines(w, 'text', 'en')).toEqual(['“a” b']);
  });
  it('keeps code verbatim', () => {
    const w = { plain: 'def f():\n    return  1', inline: [] };
    expect(expectedLines(w, 'code')).toEqual(['def f():', '    return  1']);
  });
});
