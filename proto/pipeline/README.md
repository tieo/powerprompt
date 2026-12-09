# Pipeline prototype

Measures how a model should turn a powerprompt scene into an animated result (open questions P1 to P5 in
`spec/requirements.md`), with the user's words kept out of the model's hands: the model gets ids, kinds, looks and
letter counts, never the words, and the fixed player (`player/runtime.js`) fills each element by id.

Variants, all on the same scenes (`source.typ` = `proto/parser-probe/look.typ` plus a crooked scene):

| variant | model returns | who steps the scene |
|---------|---------------|---------------------|
| C | free HTML, CSS, SVG, JS per scene; word elements carry their ids | the player: `data-step` on the scene root and a `pp-step` event |
| C-free | the same, with its own stepping code | the model's JS |
| C-tools | as C, written by an agent that renders in headless Chromium, reads the screenshots and measurements, at most 5 renders | the player |

## Files

- `extract/`: Rust extractor over `typst-syntax` 0.15. Prints `structure` (what the model sees) and `words` (what
  only the player inserts) to `data/source.json`; `source-edited.typ` is the same source with words changed, for the
  text-edit check.
- `prompts/`: `common.md` (rules, same on every call) plus one contract per variant; the scene JSON comes last, so
  the prefix is cached.
- `generate.mjs`: Claude Code CLI on the subscription, one call per scene (`--tools ""` for one shot; Bash limited
  to `node render.mjs` plus Read/Write/Edit for C-tools). `gen-openai.mjs`: the same one-shot prompts against an
  OpenAI-compatible endpoint (`CLIPROXY_URL`, `CLIPROXY_API_KEY` from the environment).
- `measure/`: `probe.js` (in-page geometry: letter boxes, clipping, overlaps, crookedness, free text, SVG crossings),
  `pixels.mjs` (shape and colour from shown/hidden screenshot pairs), `checks.mjs` (one check per look instruction,
  plus the contract checks), `run-scene.mjs` (steps with real key presses, network blocked; text edit on a fresh
  page; in-page capture with modern-screenshot), `measure.mjs` (all runs), `agent-render.mjs` (the C-tools agent's
  tool), `fixtures/make.mjs` (known-bad and known-good crooked renders).
- `report.mjs` writes `report.html`, one self-contained page.

## Rerun

From the repository root's `proto/pipeline` (heavy steps go through `remote-run`; never run two `remote-run`s of
this checkout at once, as each one's copy deletes the other's outputs on the far host):

```sh
pnpm install
# words and structure (Rust build on the far host)
remote-run --back data -- nix shell nixpkgs#cargo nixpkgs#rustc nixpkgs#gcc -c bash -c \
  'cd extract && cargo build --release -q && ./target/release/extract ../source.typ > ../data/source.json && ./target/release/extract ../source-edited.typ > ../data/source-edited.json'
# one-shot renders (network only)
node generate.mjs c claude-sonnet-5-5; node generate.mjs c claude-haiku-5-5
node generate.mjs c-free claude-sonnet-5-5; node generate.mjs c-free claude-haiku-5-5
CLIPROXY_URL=... CLIPROXY_API_KEY=... node gen-openai.mjs c <model>
# agent renders (Chromium per render)
remote-run --back runs --back work -- nix shell nixpkgs#chromium nixpkgs#nodejs -c node generate.mjs c-tools claude-sonnet-5-5
# measure everything, then the page
remote-run --back results -- nix shell nixpkgs#chromium nixpkgs#nodejs -c node measure/measure.mjs
node report.mjs
```

`node measure/measure.mjs <substring>` measures only the runs whose path contains it (`fixture`, `c-tools/`, ...).
