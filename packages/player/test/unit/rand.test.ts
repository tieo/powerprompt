import { describe, expect, it } from 'vitest';
import { rand, random } from '../../src/core/rand.js';

describe('seeded randomness', () => {
  it('gives the same number for the same keys and spreads over [0, 1)', () => {
    expect(rand('a', 1)).toBe(rand('a', 1));
    expect(rand('a', 1)).not.toBe(rand('a', 2));
    const xs = Array.from({ length: 10000 }, (_, i) => rand('k', i));
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThan(1);
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(Math.abs(mean - 0.5)).toBeLessThan(0.02);
  });
  it('repeats a generator from its seed', () => {
    const a = random('s');
    const b = random('s');
    expect(Array.from({ length: 5 }, a)).toEqual(Array.from({ length: 5 }, b));
  });
});
