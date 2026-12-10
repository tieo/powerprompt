
Output contract: the render is one JSON object:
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
- A word element's id may hold "/"; give such an element `data-pp="<id>"` instead of an `id` attribute.

Tools:
- `render` takes the render object and shows it with the real words, step by step. It answers with each word
  element's box per step, the letters cut off by the stage's edge or a clipping box, script errors, a critic's
  verdict, and a picture of every step in the next message. It reports `pass: false` when any text is cut off at any
  step; fix every failure before you stop. You may render at most 5 times; after the 5th render it refuses.
- `compute` runs JavaScript you write as the body of a function in a sandboxed worker (no DOM, no network, 2 s
  limit) and answers with the value it returns. Use it for geometry (paths, positions, a map projection), then put
  the numbers into the render yourself.

Concept first: before the first render, write in your reply three truly different visual concepts for this scene,
one line each. Different means a different idea of what the scene is (a metaphor, a camera move, type used as image,
a diagram that carries the point), not three colour schemes of one layout. Then pick one, add one line saying why it
serves this scene's words and looks best, and build that one.

Critique: every render also returns `critique`, a design critic's scores (1 to 10 on composition, typography,
hierarchy, motion, follows the look, not generic), an overall score and three concrete fixes. Apply the fixes that
serve the scene's looks, render again, and repeat. Stop when the overall score is 8 or more and the render passes
(the answer says `"stop": true`) or when the renders are used up. When you stop, reply with the word done.
