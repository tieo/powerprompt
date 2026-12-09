// Known-bad and known-good renders of the crooked scene (s4), written in the
// contract format, to prove the crookedness measurement fails a straight line
// rotated as a whole and passes letters at their own angles and heights.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const base = '#s4{display:grid;place-items:center;background:#111}#s4-e1{font:800 110px system-ui,sans-serif;color:#fff}';
const fixtures = {
  // What the first chat's model produced: one straight line, rotated a little.
  'rotated-line': { steps: 1, html: '<div id="s4-e1"></div>', css: base + '#s4-e1{transform:rotate(5deg)}' },
  // Every letter turned the same way: still a straight, tidy line.
  'same-tilt': { steps: 1, html: '<div id="s4-e1"></div>', css: base + '#s4-e1 .pp-ch{transform:rotate(-8deg)}' },
  // A timid wobble: alternate ±3° and ±0.04 em.
  'mild-wobble': {
    steps: 1,
    html: '<div id="s4-e1"></div>',
    css: base + '#s4-e1 .pp-ch:nth-child(odd){transform:rotate(3deg) translateY(.04em)}#s4-e1 .pp-ch:nth-child(even){transform:rotate(-3deg) translateY(-.04em)}',
  },
  // Genuinely jagged: every letter at its own angle and height.
  jagged: {
    steps: 1,
    html: '<div id="s4-e1"></div>',
    css: base + '#s4-e1 .pp-ch{transform:translateY(calc(sin(var(--i) * 2.3) * .3em)) rotate(calc(sin(var(--i) * 4.1 + 1) * 28deg))}',
  },
};
for (const [k, v] of Object.entries(fixtures)) writeFileSync(join(here, k + '.json'), JSON.stringify(v, null, 1));
console.log(Object.keys(fixtures).join(' '));
