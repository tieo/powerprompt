# @powerprompt/player

Plays a powerprompt presentation: the parsed source from `@powerprompt/syntax` plus one generated result per scene.
The player fills every word element with the exact words, owns stepping and time, hands labelled elements over
between scenes and states, and runs the generated code in a sandboxed frame.

```js
import { createPlayer } from '@powerprompt/player';

const player = createPlayer(container, { doc, results, libs: { gsap, Flip, flubber } });
await player.ready;
player.on('state', (e) => console.log(e.scene, e.step, e.latencyMs));
player.on('fault', (e) => console.warn(e.scene, e.phase, e.message));
await player.next();
await player.still('intro', 2, 1500); // the frame of step 2 at 1.5 s, paused
```

## What a scene's result is

The model writes one object per scene:

| field | meaning |
|-------|---------|
| `html` | markup inside the scene root; free HTML, SVG, canvas |
| `css` | stylesheet; the root is `#<scene id>` with `data-step="<k>"`, k from 0 for the first `#state` |
| `js` | body of `function (root, pp)`, run once after the words are filled |
| `libs` | libraries to load first, by name: `gsap` (with `Flip`), `flubber` |
| `viewTransition` | `false` keeps steps within the scene out of a view transition |

Every element that shows words carries `data-pp="<element id>"` (or `id="<element id>"` when the id holds no `/`)
and stays empty. The player fills it: `.pp-line[data-line]` per line (`data-block="heading|list|enum|term"`,
`data-level`), `.pp-w` per word, `.pp-ch[data-n]` per letter with `--i`, `--n` on the element; `strong`, `em`,
`code` for inline marks. Any change generated code makes to that text is undone before it is painted and reported as
a `words-overwritten` warning; a missing word element is added at the end of the scene and reported. Numbers count up
through `pp.count`, never by code writing digits.

### `pp`

| member | meaning |
|--------|---------|
| `pp.steps`, `pp.step` (`pp.state`) | step count, current step from 0 |
| `pp.t`, `pp.time` | ms since the step started, since the scene started, on the player's clock |
| `pp.on('step', ({step, from}) => …)` | after a step was applied |
| `pp.on('frame', ({t, step, time}) => …)` | every frame; draw here as a function of `t` |
| `pp.on('patch', () => …)` | after a words-only edit refilled the words |
| `pp.rand(...keys)` | a number in [0, 1) fixed by its keys |
| `pp.random(...seed)` | a seeded generator |
| `pp.count(id, {from, duration, delay, ease, only, step})` | counts the element's numbers up from `from` (default 0) in their own format; the player writes every frame and the count ends on the exact words by the end of its state |
| `pp.el(id)`, `pp.words(id)` | a word element; its words and lines (read only) |
| `pp.geometry(id, {cell, font, lineHeight})` | the words as glyphs: `cells`, `points`, `path` (outline) per glyph |

A drawing of words (a canvas or SVG with `data-pp-draws="<id>"`) is checked with `player.checkDrawing(id)`, which
reads the words back: at each letter's place it compares the drawing with every candidate letter set there in the
same font, between the real neighbours, and fails when another letter fits better than the expected one.

`player.inspect()` returns each word element's source lines (`expected`), the lines it shows (`shown`), `exact`
(it shows what the player wrote) and `counting` (a count is under way, so `shown` holds its current numbers).

## Time

Every frame is a function of (scene, step, t). The frame gives scene code the player's clock in place of the
browser's: `setTimeout`, `setInterval`, `requestAnimationFrame`, `performance.now`, `Date` and `Math.random` (seeded
per scene) all run on it, and every CSS animation, transition, Web Animation and view transition is paused and set
from it. Moving past a step runs it to its full duration first (its `after:`, else `settleMs`), so a still of
(scene, step, t) shows the frame the live run showed at t after reaching that step with next. Previous, jump and a
live move into the next scene land on the same frames once their crossfade ended: live, the old scene fades out from
the frame on screen, not settled first.

A move to another scene, back or by a jump is a view transition of `moveMs` (default 700 ms): an element under one
label in both scenes morphs from its old box to its new one, the rest crossfades. Live, its clock starts at the
input, and its animations run on the compositor, so they keep moving while the main thread is busy.

A state advances by itself after its duration, `#state(after: "2s")` in the source, which the parser hands over in
ms.

## Build and test

From `packages/player`, inside the repository's dev shell (`nix develop`, which provides Node, pnpm and the Chromium
the browser tests drive):

```sh
pnpm install
pnpm build         # dist/index.js with the frame runtime inlined, and types
pnpm test:unit     # vitest
pnpm test:e2e      # Playwright in Chromium
```

`test/fixtures/models` holds parsed models of the bench and example sources (`node test/fixtures/make-models.mjs
<built pp-syntax package>`); `test/fixtures/smoke` holds generated scenes of the bench smoke tier
(`node test/fixtures/make-smoke.mjs`).
