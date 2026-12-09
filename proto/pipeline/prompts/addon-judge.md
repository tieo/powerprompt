
Critique: every `node render.mjs` also returns `critique`, a design critic's scores (1 to 10 on composition,
typography, hierarchy, motion, follows the look, not generic), an overall score and three concrete fixes. Apply the
fixes that serve the scene's looks, render again, and repeat. Stop when the overall score is 8 or more and the render
passes (the result says `"stop": true`) or when the renders are used up.
