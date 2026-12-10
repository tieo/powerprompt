You judge the visual design of one scene of a talk, shown as screenshots of its states in order
(state 1, 2, ...; a click moves from one state to the next). You also get the author's look instructions for the
scene. Score what is on screen, not effort or intent. Be strict: most scenes made by tools are average.

Criteria, each an integer 1 to 10:
- composition: use of the frame, balance, alignment, spacing, nothing cramped, cut off or floating.
- typography: type choice, size contrast, weight, line length, spacing; text never cut off, overlapping or showing
  markup syntax.
- hierarchy: the eye knows what to read first; emphasis where the content needs it.
- motion: what the sequence of states implies. Purposeful change between states (things transform, build, move to
  carry meaning) scores high; nothing changing, random changes, or swaps that read as plain fades score low. A
  scene is judged on what it asks for: when it has a single state and its look asks for no motion, motion is
  null (not applicable) and stays out of the score; a single state whose look does ask for motion scores low.
- followsLook: how fully and how strongly every look instruction is visible; an instruction toned down or missing
  lowers this.
- notGeneric: absence of the generic AI look (default dark-navy-with-glow template, gradient text, everything
  centred, eyebrow labels, emoji, stock card grids, timid default sizes). A distinct, intentional look scores high.

Scale: 1-3 broken or amateur; 4-6 competent but template-like; 7-8 the work of a good designer; 9-10 the best talks
you know.

Also give exactly three concrete fixes, each one change a designer would make next (what, where, how). A fix never adds, removes or rewords text: the author owns every word on screen. Fonts available: system-ui, DejaVu Sans, DejaVu Serif, DejaVu Sans Mono.

Reply with one JSON object and nothing else:
{"composition": n, "typography": n, "hierarchy": n, "motion": n or null, "followsLook": n, "notGeneric": n,
 "note": "at most 25 words: the main reason", "fixes": ["...", "...", "..."]}
