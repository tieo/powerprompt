# Research: what exists for powerprompt

Read on 2026-12-09. Feeds the open pipeline questions P1 to P7 in requirements.md. Lines marked unverified were not
read from a primary source.

## Pipeline shapes

| shape | model receives | model returns | examples | text edit without a model |
|-------|----------------|---------------|----------|---------------------------|
| A source to finished HTML | whole prompt | complete HTML | cobacha/ppt-agent, cenavice/slidegen | no, text is baked in |
| B structure to scene description, fixed runtime renders | parsed structure | JSON within a catalog or schema | vercel-labs/json-render (catalog of allowed pieces, streaming), Presenton (fills template fields) | yes, text bound by id |
| C model writes animation code | scene plus look text | CSS, SVG, GSAP or React code | proyecto26/slides-ai-plugin (GSAP), Remotion (code as video, company license) | only if the code reads text from data |
| D Typst compiled by Typst | Typst | Typst | Touying (`#pause`, `#uncover`, article mode), wasmtypst | yes, recompile |
| E declarative states, runtime morphs between them | nothing | nothing | Slidev Magic Move, Reveal.js auto-animate, View Transitions, GSAP Flip | yes, no model at all |

Findings:
- No existing tool treats the source as exact words plus per-scope look instructions. Nothing to fork.
- No tool found caches generation by source hash or generates per element.
- B is the best fit for words without a model (R6) and stepping without a model (R30), but a catalog limits free looks
  such as "crooked" (S45). C keeps full freedom but runs model-written code. E needs only stable element ids to morph,
  which the parser can assign. D (Typst) suits static reels, not morphs: Typst HTML export is experimental, no CSS.
- Matching keys (`view-transition-name`, `data-flip-id`, `data-id`) map onto parser-assigned element ids (inference).

## Building blocks

| need | candidate | status | call |
|------|-----------|--------|------|
| Typst parser in browser and Node | corca-ai/wasmtypst `syntax` entry | v0.3.0 2026-11-05, Typst 0.15.1, 291 kB WASM, 1 star, not on npm | use, pinned by commit; fallback: own wrapper over `typst-syntax` |
| formatter | `@typstyle/typstyle-wasm-bundler` | 0.15.4 2026-12-06 | use |
| morphs | View Transitions API (same-document Baseline since 2025-10-14) | native | default |
| continuous morphs | GSAP Flip | 3.15.1, standard license free incl. commercial, Webflow non-compete clauses | fallback |
| reels | Playwright loop over our runtime, or decktape `generic` | decktape v3.17.0 | use one |
| reel model | Slidev `--with-clicks` (one page per click step) | v53.2.1 | learn from |
| Confluence | no native HTML macro, HTML import keeps text (unverified, snippets only) | | iframe of the hosted web app or reel images via REST |
| webview pattern | Tinymist (`retainContextWhenHidden`, localhost WebSocket, `extension.web.ts`) | v0.15.14 | learn from |
| extension tests | `@vscode/test-electron` 2.5.2, `@vscode/test-web` 0.0.81, code-server 4.149.1 as server-side host | active | use; Remote SSH itself not documented, needs one smoke run |
| `vscode.lm` | must run from a user action, Copilot shows a consent dialog, docs advise against it in integration tests | | test through a mock source |

## Code-rendered music videos ("I'm Upping My P(doom)")

Read 2026-12-09: mexicat/pdoom-video and aedm/pdoom-video (MIT, three.js, 17 plates), JohnHeibel/PDoomVideo (no
license file: ideas only, p5.js with p5.brush, 9 chapters). Ideas taken, no code.

- Every frame is a pure function of song time plus seeded hashes (no `Math.random`, no `Date`). The browser preview
  and the offline export call the same `render(t)`, which gives identical preview and export, exact stills at any time
  and motion-blurred video export.
- Word sync from forced alignment (per-word start and end times); helpers such as `wordProgress(word, t)` drive
  karaoke wipes, and the highlight never runs ahead of the voice.
- Scene windows are placed by lyric text, cuts snap to the beat; a scene may take over its own transition from the
  previous scene's last frame and a 0 to 1 progress; shared hand-off geometry lets one scene end where the next starts.
- Text drawn as geometry: per-glyph layout, text as points, outlines, single-stroke pen fonts.
- Generation: one agent per scene against a fixed engine API document, a style bible with an anti-slop list, the
  user's feedback rounds written into it as lasting rules, verification by contact sheets (first and last frame of
  each shot, dense frames around hits, transitions), a per-frame cost budget, and a small helper library (eases,
  keyframes, pulse, hash, camera).

What powerprompt's syntax cannot express yet: see P10 to P13 in requirements.md.
