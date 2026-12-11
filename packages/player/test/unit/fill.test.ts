// @vitest-environment jsdom
// The word element shows exactly the expected lines, with one letter span per letter.
import { describe, expect, it } from 'vitest';
import { expectedLines } from '../../src/core/lines.js';
import { fill, shownLines } from '../../src/frame/fill.js';
import { wordElements } from './models.js';

describe('fill', () => {
  it('shows the expected lines for every element of every source', () => {
    const bad: string[] = [];
    let n = 0;
    for (const { file, e, lang } of wordElements()) {
      const node = document.createElement('div');
      const lines = fill(node, { kind: e.kind, words: e.words!, lang });
      const want = expectedLines(e.words!, e.kind, lang);
      if (JSON.stringify(shownLines(node)) !== JSON.stringify(want) || JSON.stringify(lines) !== JSON.stringify(want))
        bad.push(`${file} ${e.id}`);
      if (node.textContent !== want.join('')) bad.push(`${file} ${e.id} text`);
      if (e.kind !== 'code') {
        const letters = want.join('').replace(/ /g, '').length;
        if (node.querySelectorAll('.pp-ch').length !== letters) bad.push(`${file} ${e.id} letters`);
        if (node.style.getPropertyValue('--n') !== String(letters)) bad.push(`${file} ${e.id} --n`);
      }
      n++;
    }
    expect(n).toBeGreaterThan(300);
    expect(bad).toEqual([]);
  });
  it('keeps the words a step leaves unchanged, so their animations run on instead of starting over', () => {
    const node = document.createElement('div');
    const w = (plain: string) => ({ plain, inline: [{ t: 'text', v: plain }] }) as never;
    fill(node, { kind: 'text', words: w('Der Kran hebt …') });
    const before = Array.from(node.querySelectorAll('.pp-w'));
    fill(node, { kind: 'text', words: w('Der Kran hebt die …') });
    const after = Array.from(node.querySelectorAll('.pp-w'));
    expect(after.map((e) => e.textContent)).toEqual(['Der', 'Kran', 'hebt', 'die', '…']);
    expect(after.slice(0, 3)).toEqual(before.slice(0, 3));
    expect(after.slice(0, 3).every((e, i) => e === before[i])).toBe(true);
    expect(after[3]).not.toBe(before[3]);
    expect(shownLines(node)).toEqual(['Der Kran hebt die …']);
    expect(node.style.getPropertyValue('--n')).toBe('15');
  });
  it('wraps marks inside words', () => {
    const node = document.createElement('div');
    fill(node, { kind: 'text', words: { plain: 'a bc', inline: [{ t: 'text', v: 'a ' }, { t: 'strong', c: [{ t: 'text', v: 'bc' }] }] } });
    expect(node.querySelector('strong')!.textContent).toBe('bc');
    expect(node.querySelectorAll('.pp-w').length).toBe(2);
  });
});
