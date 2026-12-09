// Counting numbers (anim=counting): every frame of a count is the player's, and the count ends on the exact words.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { countLines, countProgress, countText } from '../../src/core/count.js';
import { toLines, lineText } from '../../src/core/lines.js';
import { wordElements } from './models.js';

describe('count', () => {
  it('ends on the exact words of every element of every source', () => {
    for (const { e, lang } of wordElements()) {
      const lines = toLines(e.words!, e.kind, lang);
      expect(countLines(lines, 1, {}).map(lineText)).toEqual(lines.map(lineText));
    }
  });
  it('starts from `from` and keeps each number in its own format', () => {
    expect(countText('9,192,631,770 periods', 0, {})).toBe('0 periods');
    expect(countText('9,192,631,770 periods', 0.5, {})).toBe('4,596,315,885 periods');
    expect(countText('1.967,15 €', 0.5, {})).toBe('983,58 €');
    expect(countText('1.967,15 €', 0.5, { from: 1000 })).toBe('1.483,58 €');
    expect(countText('−19% in 2012', 0.5, {})).toBe('−10% in 1006');
    expect(countText('−19% in 2012', 0.5, { only: 0 })).toBe('−10% in 2012');
  });
  it('is the source text at progress 1 for any text', () => {
    fc.assert(fc.property(fc.string(), fc.float({ min: 0, max: 1, noNaN: true }), (s, p) => {
      expect(countText(s, 1, {})).toBe(s);
      // Only digits and their separators change.
      const strip = (x: string) => x.replace(/[\d.,'    -]/g, '');
      expect(strip(countText(s, p, {}))).toBe(strip(s));
    }));
  });
  it('ends by the end of its state, after its delay, on its ease', () => {
    expect(countProgress({ duration: 2000 }, 0, 60000)).toBe(0);
    expect(countProgress({ duration: 2000, ease: 'linear' }, 1000, 60000)).toBe(0.5);
    expect(countProgress({ duration: 2000 }, 2000, 60000)).toBe(1);
    expect(countProgress({ duration: 2000, delay: 500 }, 500, 60000)).toBe(0);
    // A state of 1 s squeezes a 2 s count into it.
    expect(countProgress({ duration: 2000, ease: 'linear' }, 500, 1000)).toBe(0.5);
    expect(countProgress({ duration: 2000 }, 1000, 1000)).toBe(1);
    fc.assert(fc.property(fc.integer({ min: 0, max: 5000 }), fc.integer({ min: 0, max: 5000 }), fc.integer({ min: 1, max: 9000 }), (d, delay, state) => {
      expect(countProgress({ duration: d, delay }, state, state)).toBe(1);
    }));
  });
});
