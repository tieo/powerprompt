# powerprompt web client: design brief

powerprompt turns a talk written as source (Typst syntax: exact words in `[...]`, free-text `look: "..."` per talk,
chapter, scene, state and span; one `#state` per click) into animated scenes: a model designs each scene as
HTML/CSS/SVG/JS, and a fixed player fills in the exact words and steps through the states. Its user writes a talk
(a developer giving an internal AI talk, a speaker preparing a conference talk). They spend hours on a desktop, 1440 x
900 and up, with the dark colour scheme most of the time. On a phone (390 x 844) they review and click through a talk.
The same client runs as a web app and later inside a VS Code webview. There, VS Code's own editor holds the
source, so the webview shows the preview and generation side only, about 600 to 900 px wide.

Whole app scope (a new app; every function below must have a place, as one part of one app):
- Source editor: Typst-highlighted `.typ` text, formatter, outline of chapters/scenes/states; the cursor's scene is
  the one shown.
- Live preview: the current scene as the player runs it (16:9 stage), stepping through states (next/prev, keyboard),
  timed states running by themselves, a play/pause/scrub clock, the carried elements morphing between scenes.
- Edit routing per scene, without a model where possible:
  - a word change is a swap: instant, free;
  - a look change on the talk or a chapter is a patch of every scene under it;
  - a look change inside one scene, an added state or an insert redesigns that one scene;
  - moving or removing scenes needs no model.
  The user sees which scenes an edit touched and which path each took.
- Generation per scene: queued, the model running (the agent renders up to 5 times, a critic scores each render),
  done, failed. It shows model, time, cost and the critic score against the reference level (references average 8.1
  of 10, the best model 6.9 today). One cheap model runs automatically; an expensive model or a clean full
  regenerate runs on click.
- Checks on each result:
  - cut-off or clipped text (at three sizes);
  - a word missing;
  - text the model drew that is not in the source ("foreign");
  - a look instruction the result does not follow.
  Each check marks the element in the preview.
- Versions: every result of every scene is kept, and any earlier one can be restored.
- Compare: the same scene from two or more models side by side.
- Speaker notes per scene (`#notes`), and a present mode (full screen, notes on a second view).
- Export: PDF, PowerPoint, Confluence (each animated part as a reel of its states), and a documentation version from
  selected scenes in another language.
- Rules: which rules (general, project, scene) and looks fed a generation.
- Settings: the model endpoint (relative `/v1`, OpenAI-compatible; in VS Code, Copilot's models), the models it offers,
  which model runs automatically and which on click, and spend so far.

What they want to see at a glance:
- their source and the scene it describes, side by side ("on the left my prompt and on the right the result");
- that an edit arrived in the preview, and whether it cost a model call;
- which scenes are being generated right now, which are stale, failed or flagged by a check;
- how good a scene is, and what it cost.

Actions: type in the source; click a scene in the outline or the filmstrip; next/prev state (arrows, space, click on
the stage); play/pause the clock; regenerate a scene with a picked model (click); compare models; restore a version;
fix a flagged check (jump to the element and its source line); present; export; change the endpoint and models.

The user's complaints, verbatim:
- About the first session's tool:
  - "i like the syntax, the rest is shit" (2026-12-09);
  - "i updated this but it doesn't update itself", "also did not update!" (2026-12-09);
  - "also where is the split?" (2026-12-09).
- About UI in general:
  - "i dislike text heavy ui. i prefer using proper ui for stuff";
  - "nobody reads text".

Fixed for every design:
- State is shown with real UI elements (gauges, steps, badges, filmstrips, progress, sparkline of scores), never as
  sentences; no instructions in the UI; labels are the everyday word (cancel, not "call off"; "talk" and "scene",
  never "deck" or "adapter").
- Icons from Lucide (inline its SVG paths; no network). The app icon is `assets/icon/icon.svg` (inline it).
- One clear primary action per screen; idle controls recede; nothing equally loud.
- No cream or beige app chrome, no serif display headings, no terracotta, no eyebrow labels above headings, no giant
  hero numbers. (The talk's own scenes may use their colours; the chrome around them is yours.)
- The stage keeps 16:9 and is the biggest thing on the preview side.

Data: `data.json` (real, from the measurement runs on the bench talk `clocks.typ`):
- `source`: the whole talk, 196 lines; use it in the editor.
- `scenes[]`, 13 entries. Each has:
  - `id`, `look`, `states[]` (`index`, `look`), `context` (`talkLook`, `chapterLook`);
  - `elements[]` (`id`, `kind`, `look`, `state`, `letters`) and `words` (element id to its exact words);
  - `notes`;
  - `generated`: the real Haiku output. That is `html`, `css`, `js`, `libs` (gsap/flubber, which a mock cannot
    load), plus `wallMs`, `costUsd`, `renders`, `turns` and `criticScores` (one per render, 0 to 10).
- To show a scene, put `generated.html` + `css` in a sandboxed iframe (srcdoc) at 1280 x 720, scaled. Fill each
  element whose `id` matches a key of `words` with its words. Show state n by setting `data-step="n"` on the scene
  root. Its JS may fail without its libs; show the static result.
- `editHistory[]`: 13 edits replayed on this talk. Each has `n`, `kind` (word/look/structure), `level`
  (span/scene/chapter/talk), `what` and `costUsd`/`ms`. Its `scenes` maps a scene to `path` (swap/patch/redesign),
  `beautyBefore`/`beautyAfter`, `followsLook`, `cut` (cut-off count), `missing[]` and `foreign[]`.
- `endpoint`: `base` and the `models` list. `references`: the score levels.

Fixtures (states the data lacks, add them):
- `generating`: 3 scenes in the queue, one running, at render 3 of 5, critic scores so far.
- `failed`: one scene whose model call failed (endpoint answered 429).
- `flagged`: scene `clocks-gps` with a cut-off element `clocks-gps-e4` and foreign text "-7".
- `fresh`: a new empty talk, no endpoint set yet.

Deliverable: ONE self-contained HTML file (CSS and JS inline, data.json inlined as a JS constant, no network). Side by
side on a neutral canvas, it renders these screens:
1. Workspace, 1440 x 900, dark. The user just changed the chapter look of chapter 3: four scenes are patching (one
   running, three queued). The editor's cursor is in `clocks-truetime`.
2. Workspace, 1440 x 900, light. A word edit was swapped instantly. Scene `clocks-gps` is flagged (cut-off and
   foreign text) and shown at state 2 with the marks on the stage.
3. Compare and versions, 1440 x 900, dark: `clocks-gps` from Haiku, Sonnet and Opus side by side with score, cost and
   time; its version history with restore.
4. Present mode with presenter view (notes, next state, timer), 1440 x 900, dark.
5. Phone, 390 x 844, dark: clicking through the talk with a scene list, read-only.
6. VS Code webview, 720 x 900, dark: preview and generation side only (VS Code holds the editor).
7. First run, 1440 x 900, light: fixture `fresh`, endpoint settings with the model list.

Each screen sits in its own frame with a small caption under it. Small JS components render the real data, so states
are real.
