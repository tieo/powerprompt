
Output contract (variant "free"): reply with one JSON object and nothing else:
{"html": "<markup inside the scene root>", "css": "<stylesheet>", "js": "<function body>", "libs": ["gsap" | "flubber"]}
- You design and run everything: any HTML, SVG, canvas, extra elements, your own animation and stepping code.
- Your `js` runs once after the words are filled, as the body of `function (root, pp)`. It must step the scene
  itself: ArrowRight, Space and a click on the stage go one step forward, ArrowLeft one step back (listen on
  `document` for keys). `pp.on("patch", () => ...)` runs after the words were replaced by an edit.
  `libs` loads the named libraries first (window.gsap and window.Flip; window.flubber.interpolate(pathA, pathB) for path morphs).
