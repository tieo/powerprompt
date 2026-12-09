// Random input sequences against a real talk: after every step the position is within bounds, every word element
// shows its exact words, and nothing is left over from another scene or step. A failure prints its seed and the
// shortest sequence that shows it (fast-check).
import { test } from '@playwright/test';
import fc from 'fast-check';
import { call, expectSound, frameOf, model, plainResults, start } from './harness.js';

type Cmd =
  | { c: 'next' | 'prev' | 'first' | 'last' | 'play' | 'pause' }
  | { c: 'go'; scene: number; step: number }
  | { c: 'seek'; t: number }
  | { c: 'tick'; ms: number }
  | { c: 'still'; scene: number; step: number; t: number }
  | { c: 'key'; key: string }
  | { c: 'wait'; ms: number };

const cmd: fc.Arbitrary<Cmd> = fc.oneof(
  { weight: 4, arbitrary: fc.constantFrom<Cmd>({ c: 'next' }, { c: 'prev' }) },
  { weight: 1, arbitrary: fc.constantFrom<Cmd>({ c: 'first' }, { c: 'last' }, { c: 'play' }, { c: 'pause' }) },
  { weight: 2, arbitrary: fc.record({ c: fc.constant('go' as const), scene: fc.integer({ min: -1, max: 14 }), step: fc.integer({ min: -1, max: 5 }) }) },
  { weight: 1, arbitrary: fc.record({ c: fc.constant('seek' as const), t: fc.integer({ min: 0, max: 3000 }) }) },
  { weight: 1, arbitrary: fc.record({ c: fc.constant('tick' as const), ms: fc.integer({ min: 0, max: 2000 }) }) },
  { weight: 1, arbitrary: fc.record({ c: fc.constant('still' as const), scene: fc.integer({ min: 0, max: 12 }), step: fc.integer({ min: 0, max: 4 }), t: fc.integer({ min: 0, max: 2500 }) }) },
  { weight: 2, arbitrary: fc.record({ c: fc.constant('key' as const), key: fc.constantFrom('ArrowRight', 'ArrowLeft', ' ', 'Home', 'End', 'PageDown') }) },
  { weight: 1, arbitrary: fc.record({ c: fc.constant('wait' as const), ms: fc.integer({ min: 0, max: 250 }) }) },
);

// Scene code that fights the player: rewrites words on its own timers and frames, and adds stray elements.
const HOSTILE = `
  let n = 0;
  setInterval(() => { const w = root.querySelector('[data-pp]'); if (w) w.textContent = 'noise ' + (n++); }, 170);
  pp.on('frame', ({ t }) => { if (t > 400) { const s = document.createElement('span'); s.className = 'stray'; root.append(s); } });
  pp.on('step', ({ step }) => { const w = root.querySelectorAll('[data-pp]')[step]; if (w) w.remove(); });
`;

test('random input sequences keep the position in bounds and the words exact', async ({ page }) => {
  const doc = model('talks-clocks');
  const extra = Object.fromEntries(doc.scenes.filter((_, i) => i % 3 === 0).map((s) => [s.id, { js: HOSTILE }]));
  // The first state of each scene timed, as the parser reads `#state(after: "350ms")`.
  for (const s of doc.scenes) for (const e of s.elements) if (e.kind === 'state' && e.state === 1) e.after = 350;
  await start(page, { doc, results: plainResults(doc, extra) });
  await frameOf(page).locator('body').focus();
  await fc.assert(
    fc.asyncProperty(fc.array(cmd, { minLength: 1, maxLength: 25 }), async (cmds) => {
      await call(page, 'first');
      for (const [i, x] of cmds.entries()) {
        switch (x.c) {
          case 'go':
            await call(page, 'go', x.scene, x.step);
            break;
          case 'seek':
            await call(page, 'seek', x.t);
            break;
          case 'tick':
            await call(page, 'tick', x.ms);
            break;
          case 'still':
            await call(page, 'still', x.scene, x.step, x.t);
            break;
          case 'key':
            await page.keyboard.press(x.key === ' ' ? 'Space' : x.key);
            await call(page, 'position');
            break;
          case 'wait':
            await page.waitForTimeout(x.ms);
            break;
          default:
            await call(page, x.c);
        }
        await expectSound(page, `after ${i}: ${JSON.stringify(x)}`);
      }
    }),
    { numRuns: 25, verbose: 1 },
  );
});

// Found by the property above (seed 2133877277): words a scene timer overwrote were taken as the player's own when
// a counter or a step refilled other words in the same task.
test('words a scene overwrites in the task of a step are still put back', async ({ page }) => {
  const doc = model('talks-clocks');
  const extra = Object.fromEntries(doc.scenes.filter((_, i) => i % 3 === 0).map((s) => [s.id, { js: HOSTILE }]));
  for (const s of doc.scenes) for (const e of s.elements) if (e.kind === 'state' && e.state === 1) e.after = 350;
  await start(page, { doc, results: plainResults(doc, extra) });
  for (const [m, ...a] of [['first'], ['play'], ['go', 1, 5]] as const) {
    await call(page, m, ...a);
    await expectSound(page, m);
  }
  await page.waitForTimeout(32);
  await call(page, 'tick', 665);
  await expectSound(page, 'tick');
});
