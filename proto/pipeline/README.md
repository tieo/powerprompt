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
- `judge/`: the beauty judge. `judge.mjs` has each judge model score a scene's state screenshots plus its looks on
  six fixed criteria (composition, typography, hierarchy, motion, follows the look, not the generic AI look), alone
  and never seeing another judge's scores. `refs.json` names three reference scenes from real talks on Speaker Deck;
  `calib-assets.mjs` fetches them and renders the first chat's output state by state; `calibrate.mjs` keeps a judge
  only if it scores every reference clearly above every first-chat scene. `subjects.mjs` exports measured runs as
  judge subjects.
- `derive/`: the generic route to look checks. `derive.mjs` asks a model, per look instruction, for a check over the
  measurements (`schema.md` documents them) plus a known-good and a known-bad render of the scene; `validate.mjs`
  measures both renders and keeps a check only if it passes the good one and fails the bad one (and the crooked
  fixtures where they apply), then runs the survivors on every measured result.
- `pick.mjs` writes `pick.html`: per scene, every render live and steppable side by side, blind until revealed;
  picks stay in the browser and export as JSON, to compare with the judge. `measure/pick-check.mjs` drives it.
- `report.mjs` writes `report.html`, one self-contained page: totals and per-scene cells with the spread over runs,
  judge calibration, derived checks, crooked fixtures, in-page capture.

## Data sets

`PP_DATA` picks the data set every script works on: `source` (default, `source.typ`) or `smoke` (the bench smoke
tier, `data/smoke.json` from `extract ../../bench/scenes/<smoke files>`). Each set keeps its own `runs/<set>`,
`results/<set>`, `work/subjects/<set>` and `work/derive/<set>`. Words are kept per scene, since a label carried
across scenes names one element with different words in each. `PP_RENDER_HOST` makes the C-tools agent's render tool
run on that host through `remote-run`.

## Rerun

From `proto/pipeline`. Heavy steps go through `remote-run`; the Claude CLI inside `remote-run` needs this
session's `CLAUDE_CONFIG_DIR` passed on, since `remote-run` forwards only `PATH`; that config dir must be signed
in on the host `remote-run` picks.

```sh
pnpm install
# words and structure (Rust build on the far host)
remote-run --back data -- nix shell nixpkgs#cargo nixpkgs#rustc nixpkgs#gcc -c bash -c \
  'cd extract && cargo build --release -q && ./target/release/extract ../source.typ > ../data/source.json && ./target/release/extract ../source-edited.typ > ../data/source-edited.json'

# one-shot renders, 3 runs per scene (network only)
for v in c c-free; do for m in claude-sonnet-5-5 claude-haiku-5-5; do node generate.mjs $v $m --runs 3 & done; done; wait
CLIPROXY_URL=... CLIPROXY_API_KEY=... node gen-openai.mjs c <gpt model> --runs 3
CLIPROXY_URL=... CLIPROXY_API_KEY=... node gen-openai.mjs c-free <gpt model> --runs 3
# agent renders (Chromium per render, at most 5 renders per scene)
remote-run --back runs --back work -- env CLAUDE_CONFIG_DIR="$CLAUDE_CONFIG_DIR" nix shell nixpkgs#chromium nixpkgs#nodejs -c \
  bash -c 'node generate.mjs c-tools claude-sonnet-5-5 --runs 3 & node generate.mjs c-tools claude-haiku-5-5 --runs 3 & wait'

# measure every run and the fixtures
remote-run --back results -- nix shell nixpkgs#chromium nixpkgs#nodejs -c node measure/measure.mjs
remote-run --back results/capture-stress.json -- nix shell nixpkgs#chromium nixpkgs#nodejs -c node measure/capture-stress.mjs

# beauty judge: calibration assets (the first chat's showcase.html and runtime.html come from the old code's
# history), calibration, then the runs
remote-run --back work/calib -- nix shell nixpkgs#chromium nixpkgs#nodejs -c node judge/calib-assets.mjs <showcase.html> <runtime.html>
CLIPROXY_URL=... CLIPROXY_API_KEY=... node judge/calibrate.mjs --judges sonnet,haiku,opus,<gpt model>
node judge/subjects.mjs > /tmp/subjects.txt
CLIPROXY_URL=... CLIPROXY_API_KEY=... node judge/judge.mjs --judges <trusted judges> $(cat /tmp/subjects.txt)

# derived checks
node derive/derive.mjs claude-sonnet-5-5
remote-run --back work/derive -- nix shell nixpkgs#chromium nixpkgs#nodejs -c node derive/validate.mjs claude-sonnet-5-5

# pages
node report.mjs
node pick.mjs
remote-run -- nix shell nixpkgs#chromium nixpkgs#nodejs -c node measure/pick-check.mjs
```

`node measure/measure.mjs <substring>` measures only the runs whose path contains it (`fixture`, `c-tools/`, ...).
