# powerprompt web client: editing a talk through a UI

powerprompt turns a talk into animated scenes. Today the user writes the talk as Typst-syntax source text in a code
editor, and a model designs each scene as HTML/CSS/SVG/JS that a fixed player steps through. The user now wants the
talk edited through a UI, not by typing source text.

## Who and where

- **Desktop:** the person writing the talk works over several days, mostly at 1440 x 900 or larger, in the dark scheme.
- **Phone (390 x 844):** they click through the talk to rehearse, and fix a word or two on the go.
- **VS Code:** the same client runs in a VS Code webview, 600 to 900 px wide, beside VS Code's own editor.
- **The file stays the same.** The talk is still saved as `<name>.typ` source, so it lives in git, opens in VS Code and
  syncs with a folder on disk. The UI edits that file. Whether the source text stays reachable in the web app, and
  where, is the designer's call; say what you chose and why.

## The talk's structure (what the UI edits)

`data.json` → `source` is the whole real talk (196 lines). Its parts:

- **Talk:** a name; `look` (free text, e.g. "flat, two colours only: ink #111111 on paper #F4F1EA, one accent
  #E4002B …"); `lang`.
- **Chapter** (optional grouping): its own `look` (e.g. "diagrams only, ink lines on paper"). It holds scenes.
- **Scene** (`#scene`): the unit a model designs. It has:
  - a `look` (e.g. "a single horizontal interval bar that widens and narrows; words inside it");
  - an id label such as `<truetime>`;
  - `#notes[...]` (speaker notes).
- **State** (`#state`): one click within a scene. It has an optional `look` (what changes on this click). Its content
  is the exact words, which can be:
  - plain lines;
  - a heading (`= What is a second?`);
  - list items (`- Time zones always differ by whole hours.`);
  - a code block.
- **Span** (`#span(look: …)[words] <id>`): a piece of words inside a state with its own look (e.g. "huge number"). The
  same span id may recur across states (the bar that shrinks).

The words are exact: the player puts them on stage letter for letter. A look is a free-text wish to the model.

Every edit has a price, and the app routes it by itself:
- **Words only:** swapped in at once, free, without a model.
- **A look on the talk or a chapter:** patches every scene under it.
- **A change inside one scene** (its look, a state added or removed, a span): redesigns that scene.

The `models` setting picks a model per action: patch Haiku 5.5, redesign Sonnet 5.5, final generation Opus 5.5.
`editHistory` in data.json lists 13 real edits with their kind, the path taken and cost. Updates run by themselves 2 s
after the user stops changing something, under a daily spend limit ($0.50 a day); once it is reached, they run on
click.

## Whole app (keep every part; editing is one part of it)

Today's app is one workspace with the source editor at left (35 % of the width) and a preview at right. The preview
holds:
- the scene toolbar: scene name and number, Versions, Regenerate with its model menu;
- the stage, 16:9, as wide as the pane;
- the scene's steps as thumbnails;
- a row of neighbouring scenes.

The stage follows what is being edited down to the step.

Status shows only while true:
- an update running: a top bar progress item with a segment per scene, and a chip on the stage with model, estimate
  and elapsed time;
- a problem found by checks: text cut off, a word missing, text not in the source, a look not followed. It is marked
  on the stage and on what it belongs to, with a popover offering "Redesign scene" and "Ignore";
- a failed model call (429): the last good result stays, with Retry.

One menu (the talk name in the top bar, Ctrl+K) lists every action with its shortcut and current value. The groups:
- Talk: new, open example, open, save, rename, import or download as zip;
- Edit: undo, redo, find, go to scene;
- View: overview, theme;
- Scene: next or previous step, regenerate (with model and cost), regenerate with model, versions, next problem,
  update now, cancel;
- Present: present, open on phone, final generation (with model and cost);
- Export: PDF, PowerPoint, Confluence, documentation version;
- Settings: endpoint, models per action, automatic updates, spend;
- Help.

The other screens:
- **Overview (Alt+O):** all scenes by chapter with their status.
- **Versions of a scene:** compare two side by side, restore; the cost, score and model of each.
- **Present mode:** presenter view with notes.
- **Settings, Spend, Final generation, First run.**

Estimates name their basis: "12 runs" from the talk's own runs, "typical" from measured values.

What is new: the user edits through UI everything they write today as text:
- words;
- structure: add, remove and reorder chapters, scenes and states;
- looks at each level, and spans inside words;
- notes.

## At a glance, while editing

- The scene and step being edited, live on the stage.
- Where in the talk they are (chapter, scene, step), and what else is there.
- What an edit will cost before it runs (free swap, patch or redesign, with the model and the estimate), and that it is
  running or done.
- Problems on the stage, at the part they belong to.

## Actions to design

Each needs a screen state:
1. **Change words.** Everyday and constant. A typo fix must be as quick as clicking the word and typing.
2. **Change a look:** the talk's, a chapter's, a scene's, a state's or a span's. Show what it will cost.
3. **Add a state to a scene, add a scene, reorder scenes, remove one.** Undo is always there.
4. **Mark words as a span and give it a look,** for example the number "9,192,631,770" as "huge number".
5. **Write notes.**
5b. **Reuse an element in the next scene so it morphs across.** The same label on an element in two scenes makes the
   player carry it over: the example shares `<counter>` across 4 scenes. The user asks: "what if i wanna reuse sth in
   the next scene do we not allow morph?" Today this is invisible. Make reuse, and the transition between scenes and
   between steps, something the user sees and sets in the UI.
6. **Lists, headings, a code block** inside a state.
7. **Jump anywhere in a long talk** (13 scenes here; plan for 60).

## The user's words, verbatim

- "I think we should edit with a ui not the text" (2026-12-10)
- "states and scenes should be visible at the same time" (2026-12-10): the steps of the scene being edited and the
  other scenes are both on screen at once, in every screen of the deliverable
- "KISS on the surface, but you can still do EVERYTHING you might wanna do, and still don't make it hard to find stuff
  (like Word or that shit)" (2026-12-10)
- "so we now have two menus that do the same shit" (2026-12-10): one way to each thing
- "and no info about anything like model and price etc" (2026-12-10)
- "y ok but what about the unused space" (2026-12-10): about a stage centred with empty bands around it
- "i dislike text heavy ui. i prefer using proper ui for stuff", "nobody reads text"
- "i think the ui in none of them is clear enough and maybe you should put together slides and the text or sth?"
  (2026-12-10, after a first round of four editor designs): the user could not see at a glance what is what. Pair
  each slide with the text that makes it, so the talk reads as one sequence where every step's words sit beside the
  picture they produce, and an edit on either side shows on the other. How the pairing looks (rows, a script with
  pictures in its margin, pages, something else) is the designer's call; the pairing itself and its clarity are the
  point. Every part of the screen must make obvious what it is and what clicking it does, without reading.

## Fixed for every design

- State is shown with real UI elements, never sentences. No instructions in the UI. Labels use everyday words ("talk",
  "scene", "step", "look", "cancel"; never "deck").
- Icons from Lucide, inline SVG paths, no network. The app icon is `assets/icon/icon.svg` in the repo; inline it.
- One clear primary action per screen. Idle controls recede, and nothing is equally loud.
- Every element that shows something has a click action where one is reasonable.
- No cream or beige chrome, no serif display headings, no terracotta, no eyebrow labels, no giant hero numbers. The
  talk's own scenes keep their colours; the chrome is yours.

## Data

`../data.json` (one folder up) is real, from measurement runs on the talk `clocks.typ`:
- `source`: the talk.
- `scenes[]`: 13 entries, each with:
  - `id`, `look`, `states[]` (index, look), `context` (talkLook, chapterLook);
  - `elements[]` (`id`, `kind`, `look`, `state`), `words` (element id to its exact words), `notes`;
  - `generated` (`html`, `css`, `js` and the libs gsap and flubber, which a mock cannot load), `wallMs`, `costUsd`,
    `renders`, `criticScores`.
- To show a scene: put `generated.html` + `css` in a sandboxed iframe (srcdoc) at 1280 x 720, scaled. Fill each
  element whose `id` matches a key of `words` with its words. Set `data-step="n"` on the scene root for state n. Show
  the static result when its JS fails without the libs.
- `editHistory[]`: real edits with their path and cost.
- `endpoint.models`: the model list.

Fixtures to add:
- `typing`: the user is changing words in `clocks-truetime` state 2 ("1 to 7 ms" → "1 to 9 ms"); free swap, shown on
  the stage at once.
- `look-edit`: the user edits the look of chapter 3 ("diagrams only, ink lines on paper"). Three scenes will be patched
  with Haiku 5.5, about $0.003 each and about 10 s, typical.
- `restructure`: a new state is being added to `clocks-gps`, and the scene `ntp` is dragged before `truetime`.
- `span`: "9,192,631,770" in `clocks-cesium` is being marked as a span with look "huge number".
- `problem`: `clocks-gps` element `clocks-gps-e4` is cut off on the stage (33 of 47 letters visible).

## Deliverable

ONE self-contained HTML file: CSS and JS inline, `../data.json` inlined as a JS constant, no network. Side by side on a
neutral canvas, each screen in its own frame with a short caption under it:

1. Workspace, 1440 x 900, dark, at rest: editing `clocks-truetime`, step 2.
2. Changing words (fixture `typing`), 1440 x 900, dark.
3. Changing a chapter look with its cost before it runs (fixture `look-edit`), 1440 x 900, dark.
4. Restructuring: adding a state, reordering scenes, undo in reach (fixture `restructure`), 1440 x 900, dark.
5. Marking a span and giving it a look (fixture `span`), 1440 x 900, light.
6. A problem on the stage and at the part it belongs to (fixture `problem`), 1440 x 900, dark.
7. A long talk: jumping to scene 47 of 60 (repeat the 13 scenes with suffixes), 1440 x 900, dark.
8. Phone 390 x 844, dark: fixing a word while clicking through.
9. VS Code webview 720 x 900, dark: the preview side, where VS Code's own editor holds the source text.

Small JS components render the real data, so the states are real.

## Round 3: quick layout mocks (2026-12-11)

The user's words: "i also want ones that can be used in vs code and where the they are a text/edit area that can be
switchable without the images etc also do the mocks with sonnet and make htem mainly visual or wahtever you ca do so
they're fast we need to gquickly iterate over layouts".

- Every layout works inside the VS Code webview (720 x 900) as well as the web page (1440 x 900).
- The words are an edit area. One switch hides the pictures, leaving only the text to edit, and brings them back. The
  layout with the pictures off reads like a plain document.
- These mocks are for comparing layouts fast: real words from `../data.json`, slide pictures as simple static drawings
  (the scene's title words on a coloured 16:9 card), no generated scene code.
