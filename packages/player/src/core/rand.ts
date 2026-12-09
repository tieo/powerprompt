// Seeded randomness for scene code: the same keys give the same number in every frame, every replay and every still.

/** 32-bit hash of any keys (strings and numbers), FNV-1a over their text followed by a final mix. */
export function hashKeys(keys: readonly unknown[]): number {
  let h = 0x811c9dc5;
  const s = keys.map((k) => (typeof k === 'number' ? k.toString(36) : String(k))).join('\u0001');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** A number in [0, 1) fixed by its keys: `rand('star', i)`. */
export function rand(...keys: unknown[]): number {
  return hashKeys(keys) / 4294967296;
}

/** A generator of numbers in [0, 1) that starts from `seed` (mulberry32). */
export function random(...seed: unknown[]): () => number {
  let a = hashKeys(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
