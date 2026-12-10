# powerprompt web client: design brief

powerprompt turns a talk written as source into animated scenes. The source is Typst syntax: the exact words go in
`[...]`, and a free-text `look: "..."` can sit on the talk, a chapter, a scene, a state or a span. Each `#state` is one
click. A model designs each scene as HTML/CSS/SVG/JS; a fixed player fills in the exact words and steps through the
states.

The user writes a talk over several days, mostly on a desktop (1440 x 900 and larger) in the dark colour scheme. On a
phone (390 x 844) they click through the talk to rehearse or review. The same client later runs inside a VS Code
webview, where VS Code's own editor holds the source and the webview shows only the preview side (600 to 900 px wide).

## The thesis

KISS on the surface, but the user can still do everything they might want, and nothing is hard to find (unlike Word,
where features hide in ribbons and dialogs). In the user's words: "KISS on the surface, but you can still do EVERYTHING
you might wanna do, and still don't make it hard to find stuff (like Word or that shit)".

What that means here, from the research below:
- The first screen shows only what the user needs every minute. Its presence says "this matters"; everything there
  must earn it (NN/g, progressive disclosure: "disclose everything that users frequently need up front", and keep the
  initial display free of rarely used or confusing features).
- At most two levels: the surface, and one level behind it. A third level loses people (NN/g: "designs that go
  beyond 2 disclosure levels typically have low usability").
- Every action, including the rare ones, is findable in one place by name: one menu that lists every action with its
  shortcut, plus a command palette (Ctrl+K) that searches the same list. One way to reach each secondary thing,
  clearly labelled.
- Status appears only when there is something to know. A scene that is fine shows nothing; a scene being generated
  shows a small progress mark; a scene with a problem shows the problem itself where it is.
- Comparable products do this already:
  - Typst's web app has an editor and a preview, with rare things in a File/View menu and one "quick export" button.
  - Slidev hides its controls until the mouse goes to a corner. Everything has a key, `o` opens an overview of all
    slides, and presenting is a separate mode.

## How the app is used: frequency and importance

This table decides the layout. "Surface" is on screen all the time; "one step" is one click or key away from the
surface; "menu" is in the menu and the palette only.

| action or information | how often | how important | where |
|---|---|---|---|
| type in the source | constantly | essential | surface: the editor, full height |
| see the scene under the cursor, live | constantly, after every edit | essential | surface: the stage, biggest thing on the preview side, follows the cursor by itself |
| step through that scene's states (next/prev) | very often | high | surface: arrow keys and space on the stage, a small step indicator |
| know an edit arrived, and whether it is still generating | every edit | high, but only while it is happening | surface, only while true: a small progress mark on the stage and beside the scene in the source |
| see a problem (text cut off, a word missing, text the model added, a look not followed) | sometimes | high when it happens | surface, only while true: marked on the stage and on the source line, says what the problem is |
| jump to another scene | often | medium | moving the cursor in the source; a scene list one step away |
| regenerate a scene, or try another model | a few times an hour | medium | one button on the stage, with the model as its dropdown |
| see the whole talk at once (all scenes, which are generating or have problems) | a few times a session | medium | one step: overview (key `o`) |
| compare models or restore an earlier version of a scene | rarely, per scene | medium | one step from the scene: its versions |
| cost and score of a scene | rarely | low moment to moment | one step: with the scene's versions |
| speaker notes | while rehearsing | medium | in present mode; in the editor they are source anyway |
| present | once per talk, rehearsals a few times | high when it happens | surface: one clear button |
| export (PDF, PowerPoint, Confluence, documentation version) | once per talk | high when it happens | menu |
| model endpoint and which model runs by default | once | high once | first run; then menu |
| which rules and looks fed a generation | rarely, when debugging | low | one step from the scene's versions |
| total spend | rarely | low | menu (settings) |

Edits route themselves, so the user never picks a path:
- a word change is swapped in at once, free;
- a look change on the talk or a chapter patches every scene under it;
- a change inside one scene redesigns that scene.

The user only needs to see that a scene is updating and when it is done. The path name can sit one step away.

## Fixed for every design

- Icons from Lucide (inline its SVG paths; no network). The app icon is `assets/icon/icon.svg` in the repo; inline it.
- State shown with real UI elements, never sentences; no instructions in the UI; everyday words ("talk", "scene",
  "cancel"; never "deck").
- One clear primary action per screen; idle controls recede.
- No cream or beige chrome, no serif display headings, no terracotta, no eyebrow labels, no giant hero numbers. The
  talk's own scenes keep their own colours; the chrome is yours.

## Data

`data.json` is real, from the measurement runs on the test talk `clocks.typ`:
- `source`: the whole talk, 196 lines; use it in the editor.
- `scenes[]`, 13 entries. Each holds:
  - `id`, `look`, `states[]`, `context` (`talkLook`, `chapterLook`);
  - `elements[]` (`id`, `kind`, `look`, `state`), `words` (element id to its exact words), `notes`;
  - `generated`: the real output. That is `html`, `css`, `js` and `libs` (gsap/flubber, which a mock cannot load),
    plus `wallMs`, `costUsd`, `renders` and `criticScores` (0 to 10 per render).
- To show a scene, put `generated.html` + `css` in a sandboxed iframe (srcdoc) at 1280 x 720, scaled. Fill each element
  whose `id` matches a key of `words` with its words. Set `data-step="n"` on the scene root for state n; show the
  static result when its JS fails without its libs.
- `editHistory[]`: 13 real edits. Each has its `kind`, `level` and `what`, and per scene: `path`, `beautyBefore` /
  `beautyAfter` and the checks (`cut`, `missing`, `foreign`).
- `endpoint.models`: the model list. `references`: reference talks score 8.1, the best model 6.9.

Fixtures to add:
- `working`: three scenes updating after a chapter look change, one done, two in progress.
- `problem`: scene `clocks-gps`, its element `clocks-gps-e4` cut off, and the number "-7" drawn but not in the source.
- `failed`: one scene whose model call failed (the endpoint answered 429).
- `fresh`: a new empty talk, no endpoint set yet.

## Deliverable

ONE self-contained HTML file (CSS and JS inline, data.json inlined as a JS constant, no network). Side by side on a
neutral canvas it renders these screens, each in its own frame with a short caption under it:
1. Workspace, 1440 x 900, dark, at rest: cursor in `clocks-truetime`, nothing generating, no problems.
2. Workspace, 1440 x 900, dark: fixtures `working` and `problem` (the cursor in `clocks-gps`).
3. Workspace, 1440 x 900, light: the menu open, every action listed with its shortcut. Show the palette (Ctrl+K)
   searching "exp" in the same frame or a second one.
4. Overview, 1440 x 900, dark: all 13 scenes, with fixtures `working`, `problem` and `failed`.
5. Versions of `clocks-gps`, 1440 x 900, dark: the one step behind a scene. Earlier versions and other models' results
   to restore or compare, with score and cost.
6. Present mode with presenter view, 1440 x 900, dark.
7. Phone, 390 x 844, dark: clicking through the talk.
8. VS Code webview, 720 x 900, dark: the preview side only.
9. First run, 1440 x 900, light: fixture `fresh`, setting the endpoint and default model.

Small JS components render the real data, so states are real. Compare in screen 5 may show the real Haiku result
restyled for the other models, with made-up scores; the caption says so.
