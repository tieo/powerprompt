# pp-syntax

Parses a powerprompt source into a document model: chapters, scenes, the states that are their steps, spans, loose
text, tables, code blocks and notes, each with its `look` and its words, every element under an id that survives edits. A diff
between two models tells a caller whether an edit needs a model call. Rust library, and one npm package
(`@powerprompt/syntax`) for browsers and Node built with wasm-bindgen.

The source is Typst syntax, read with `typst-syntax` 0.15:

```typst
#import "prelude.typ": *
#talk(look: "dark, calm", lang: "de")

#chapter(look: "one continuous canvas, the camera slides between scenes")[
  #scene(look: "left a morphing SVG, right headline and subtitle")[
    #state(look: "smooth gray circle")[= Durchschnitt \ Ohne Vorgaben]
    #state(look: "sharp emerald star")[
      #span(look: "amber rule")[100 % sicher → exakt] <rule>
    ]
    #notes[Ohne Vorgaben zieht KI immer zum Durchschnitt.]
  ] <intro>
]
```

| call | where | takes |
|------|-------|-------|
| `#talk` | top level, once | `look`, `lang` |
| `#chapter` | top level | `look`, `lang`, a body of scenes, an optional label |
| `#scene` | top level or in a chapter | `look`, `lang`, a `[...]` body, an optional label |
| `#state` | directly in a scene | `look`, `after` (a duration in quotes: `"2s"`, `"500ms"`), an optional body; one step each |
| `#span` | in a scene, a state, a span or a cell | `look`, a body |
| `#table` | where a span can be | `look`, `columns`, one `[...]` per cell |
| `#notes` | in a scene or a state | a body |

A label (`<name>`) right after a chapter, scene or element call names it.

A fenced code block (```` ```ts ````) in a body is a code element. Every `look` is free text in quotes; the parser
never reads meaning into it, so a look like "appears on click" without a `#state` is fine.

## Words

Each `[...]` body is one unit of on-screen text, kept whole with its inline markup: strong, emph, headings, line
and paragraph breaks, smart quotes, shorthands such as the minus in `-19%`, inline code and math. A body that holds
elements (`#span`, `#state`, a code block) is split at them, and each run of loose text between them becomes a
`text` element; a body without elements is the words of its owner.

`words.plain` is the text as shown, markup removed: `\` is a newline, a blank line two, shorthands and escapes are
resolved, whitespace collapses as Typst collapses it. Smart quotes stay as typed (`"`, `'`), since their glyph
depends on the language and the position; `inline` marks them as `quote` nodes for the player to set.

## Ids

| element | id |
|---------|----|
| chapter | its label, or `ch<n>` by position |
| scene with a label `<intro>` | `intro` |
| scene without a label | `s<n>` |
| element with a label `<ruler>` | `ruler` |
| element without a label | scene id, `/`, a kind prefix and its number among its unlabeled kind in the scene: `st` state, `sp` span, `t` text, `c` code, `n` notes, `tb` table, `cl` cell (`s3/sp2`) |

The same element label in several scenes, or in several states of one scene, is one element carried across them: it
keeps one id, and `carried` lists each such label with its scenes. Within one step a label names one element.
Labels of a generated form (`s3`, `ch2`, `sp1`) are refused; scenes and chapters need unique labels, and an element
label may not name a scene or chapter.

A stored generation is keyed by these ids, so they have to survive the edits that need no new generation, and an
edit has to disturb as few of them as possible:

- **Words and looks never enter an id.** Changing words or a look keeps every id, so words-only edits reuse every
  stored generation (R6) and a look edit invalidates only its own element (R7).
- **Element ids count per kind within their scene.** Inserting or removing an element renumbers only the later
  elements of the same kind in the same scene. Nothing outside the scene moves.
- **Scene ids do not come from positions.** No content-free property of an unlabeled scene survives the insertion
  of another scene before it, so the id comes from the previous model instead: `parse(src, prev)` matches each
  unlabeled scene to the scene of `prev` it continues and keeps that scene's id. Matching takes scenes that are
  equal apart from position first (longest common subsequence), then, between those, scenes with the same element
  shape (so a scene whose words or looks changed keeps its id), then the rest by order. A scene with no match gets
  `s<nextScene>`, and `nextScene` only grows, so a removed scene's id is never given to another scene and a stale
  generation can never attach to it. Without `prev` (the first parse of a file), scenes are numbered by position.
- **A label pins an id** for callers that want an id independent of any earlier model, for example across copies of
  a file, and labels are how an element is carried from scene to scene. Adding or removing a label changes the id.

The caller stores the model it generated from and passes it as `prev` on the next parse, also across sessions.
Two scenes that are identical in every word and look are indistinguishable; when one of them is inserted or
removed, which of the two keeps the old id is arbitrary, and the result is the same either way.

## Diagnostics

Each diagnostic has `severity`, a stable `code`, a `message` and a `range` (1-based line, 1-based column in UTF-16
units as JavaScript and VS Code count them, plus UTF-16 offsets `start`/`end`).

| code | severity | when |
|------|----------|------|
| `syntax` | error (or warning) | Typst's own parser reports it |
| `unknown-function` | error | a call that is no powerprompt function (`#box`, `#slide`) |
| `misplaced` | error | a powerprompt call where it cannot stand (`#state` outside a scene's body, `#scene` in a scene) |
| `look-not-string` | error | `look:` given anything but a string literal |
| `not-a-number` | error | `columns:` given anything but a whole number |
| `not-a-string` | error | `lang:` given anything but a string literal |
| `not-a-duration` | error | `after:` given anything but a duration in quotes (`"2s"`, `"1.5s"`, `"500ms"`) |
| `unknown-argument` | error | a named argument the call does not take, or a positional one |
| `duplicate` | error | an argument or body given twice, a second `#talk` |
| `label` | error or warning | a label of generated form, a scene or chapter label used twice, an element label twice in one step; a label after plain words |
| `code` | error | Typst code such as `#let x` or `#x` inside words |
| `outside-scene` | warning | words outside any scene, which are never shown |
| `ignored` | warning | Typst rules and bindings at the top level (`#set`, `#show`, `#let`) |
| `ref` | warning | `@name`, a Typst reference, where literal text was probably meant |

## Diff

`diff(old, new)` matches scenes by id and elements by id and step, and lists only what changed:

| field | meaning |
|-------|---------|
| `regenerate` | the scenes a model call is needed for: added scenes, and scenes whose own look, context or structure changed, or an element's look or structure |
| `needsModel` | `regenerate` is not empty |
| `file.look`, `file.lang` | the `#talk` look or language changed |
| `scenes[].status` | `added`, `removed` or `changed` |
| `scenes[].words`, `.look`, `.lang` | the scene's own words, look or language |
| `scenes[].context` | the look around the scene changed: the file look, its chapter's look, or it moved into a chapter with another look |
| `scenes[].structure` | an element was added, removed or moved, or the step count changed |
| `scenes[].elements[]` | per element: `status`, `words`, `look`, `structure` (kind, nesting, step, code language, columns), `after` (a state's duration, which needs no model) |

Words and languages never need a model: the player puts the new words into the stored result, so translating a
talk regenerates nothing. Removing a scene, or moving it within its chapter, needs no model either.

The edit scripts of the benchmark talks (`bench/talks/*.edits.json`) are replayed as tests: each step's
`regenerate` must equal the step's `regenerates`, miss every scene in `mustNotRegenerate`, and keep every id in
`idsStay`.

## JavaScript

```js
import { parse, diff } from '@powerprompt/syntax';

const a = parse(source);          // { version, look, lang, chapters, scenes, carried, nextScene, diagnostics }
const b = parse(edited, a);       // ids carried over from a
diff(a, b).needsModel;            // false for a words-only edit
```

Node resolves the `node` export (the wasm file is read from disk); browsers and bundlers get the default export,
which fetches the wasm file next to the module. `index.d.ts` types the model.

## Build and test

From the repository root:

```sh
nix develop -c cargo test -p pp-syntax          # unit, property and benchmark tests
nix build .#pp-syntax-wasm                      # the npm package in ./result
nix flake check                                 # also loads the package in Node
```
