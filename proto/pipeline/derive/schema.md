You write one measurable check for one look instruction of a scene of an animated talk, plus two renders of the
scene that the check must tell apart. The scene is rendered in headless Chromium by a fixed player and measured;
your check reads only those measurements.

Measurements: `steps` is an array, one entry per step (state) of the scene, in order. Each entry:
  snap.elements[id]       for every word element id: { visibleFrac (0..1 of letters drawn), box {x,y,w,h} (px,
                          stage 1280x720, union of visible letters), fontSize (px), opacity (product up the tree),
                          lines: [{ box, letterHeight (mean px height of the line's letter boxes), fontSize }] }
  snap.crooked[id]        for visible text elements: { angleSd (deg, spread of letter angles around their line),
                          heightSd (em, spread of letter heights around the best straight baseline),
                          neighbourFrac (0..1, share of adjacent letters that differ), letters }
  snap.visual             the largest SVG or canvas outside the word elements, or null: { tag, key (same value on
                          every step while it is the same DOM node), box, dots (visible small circles),
                          dotsGlow (0..1 of them with a filter), intersections (self-crossings of its strokes) }
  snap.visualTexts        text on stage the player did not insert: [{ text, fontSize, opacity, box }]
  snap.clipped            letters cut off or off stage: [{ id, unit, why }]
  snap.overlaps           pairs of word elements whose letters overlap: [[idA, idB, count]]
  shape                   pixels of snap.visual, or undefined: { pixels, cv (radius variation, circle ~0),
                          peaks (points of the outline), depth (min/max radius, star < 0.7), hue (0..360),
                          chroma (0..1), sat, lum }
  colours[id]             pixels of each word element that has letters drawn: { pixels (count that change when
                          it is hidden, 0 = not seen), frac, hue, chroma, sat, lum, bgLum (lightness behind it) }
  textColours[i]          the same for snap.visualTexts[i] (null when not measured)
  lineBg                  for code elements: mean RGB [r,g,b] behind each line with the text made transparent
Hues: red ~350-15, amber ~25-52, green ~85-165, emerald ~128-172, rose ~315-12, gray = chroma < 0.08.
An element is seen at a step when colours[id] exists and colours[id].pixels >= 40.

Reply with one JSON object and nothing else:
{"check": "<body of function (steps, scene) returning {pass: boolean, value: string}>",
 "good": <render>, "bad": <render>}
- check: plain JavaScript, no imports, no I/O. `scene` is the scene structure you are given. `value` says in a few
  words what was measured. Measure the instruction itself, as strictly as a careful reader of it would.
- good: a render of the whole scene that clearly follows this look instruction.
- bad: the same render changed only so that it clearly violates this one instruction, the way a tool that ignores
  or tones it down would.
- A render is {"steps": n, "html": "...", "css": "...", "js": "", "libs": []}: html goes inside the scene root
  `#<scene id>` (1280x720); it holds one empty element per word element id, which the player fills with the words
  (lines .pp-line, words .pp-w, letters .pp-ch with CSS variable --i); the player sets data-step="k" on the root
  for step k, so style steps with `#s1[data-step="1"] #s1-e3 {...}`. Never write the words yourself. Offline only.
