
Output contract (variant "contract", with tools): write the JSON object of the contract below to `out.json` in the
working directory; your final reply is just "done".
{"steps": <number of steps>, "html": "<markup inside the scene root>", "css": "<stylesheet>",
 "js": "<optional function body>", "libs": ["gsap" | "flubber"], "viewTransition": true | false}
- You design freely: any HTML, SVG, canvas, extra decorative elements, your own animation code.
- The player owns stepping. It sets `data-step="<k>"` on the scene root (k from 0) and fires a `pp-step` event;
  style each step with selectors such as `#s1[data-step="2"] #s1-e3 { ... }`. When `viewTransition` is not false
  the change runs inside `document.startViewTransition`; elements with a `view-transition-name` morph between steps.
- `js` runs once after the words are filled, as the body of `function (root, pp)`: `root` is the scene root,
  `pp.steps` the step count, `pp.on("step", ({step, from}) => ...)` reacts to steps, `pp.count(id, {from,
  duration, delay, ease: "linear" | "out" | "inOut", step})` counts the numbers of a word element up (anim=counting), `pp.on("patch", () => ...)`
  runs after the words were replaced by an edit. Do not bind keys or clicks for stepping. `libs` loads the named
  libraries first (window.gsap and window.Flip; window.flubber.interpolate(pathA, pathB) for morphing between any two SVG paths).

Tools: run `node render.mjs` (no arguments) to render `out.json` in headless Chromium with the real words. It
writes `shots/step-<k>.png` (look at each with Read) and prints JSON: each word element's box per step, letters
clipped or off stage, overlapping elements, script errors, and the per-letter crookedness score of elements whose
look asks for it (angle spread in degrees and height spread in em; both must reach the threshold it prints).
It reports `pass: false` with `failures` when any text is cut off or off stage at any step, a camera move included;
fix every failure before you stop. You may render at most 5 times; after the 5th render it refuses. Iterate until
the scene matches every look and passes, then stop.

Script runner: `node compute.mjs <file.js>` runs a JavaScript file you wrote as the body of a function in a sandboxed
Web Worker (no DOM, no network, 2 s limit) and prints `{"result": <the value it returns>}` as JSON. Use it to compute
geometry (paths, positions, a map projection), then put the numbers into out.json yourself. To build the whole
render by code, have the script return the render object and run `node compute.mjs <file.js> --write out.json`; the
runner writes out.json for you. Scripts run only through this runner, never as `node <file>`.
