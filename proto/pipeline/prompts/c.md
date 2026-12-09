
Output contract (variant "contract"): reply with one JSON object and nothing else:
{"steps": <number of steps>, "html": "<markup inside the scene root>", "css": "<stylesheet>",
 "js": "<optional function body>", "libs": ["gsap" | "flubber"], "viewTransition": true | false}
- You design freely: any HTML, SVG, canvas, extra decorative elements, your own animation code.
- The player owns stepping. It sets `data-step="<k>"` on the scene root (k from 0) and fires a `pp-step` event;
  style each step with selectors such as `#s1[data-step="2"] #s1-e3 { ... }`. When `viewTransition` is not false
  the change runs inside `document.startViewTransition`; elements with a `view-transition-name` morph between steps.
- `js` runs once after the words are filled, as the body of `function (root, pp)`: `root` is the scene root,
  `pp.steps` the step count, `pp.on("step", ({step, from}) => ...)` reacts to steps, `pp.count(id, {from,
  duration, delay, ease: "linear" | "out" | "inOut", step})` counts the numbers of a word element up (anim=counting), `pp.on("patch", () => ...)`
  runs after the words were replaced by an edit (rebuild anything you derived from them). Do not bind keys or
  clicks for stepping. `libs` loads the named libraries first (window.gsap and window.Flip;
  window.flubber.interpolate(pathA, pathB) for morphing between any two SVG paths).
