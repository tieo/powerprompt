# Benchmark scenes

A collection of powerprompt sources that generation is measured on. Each file in [scenes/](scenes/) holds one
scene, or a sequence of two or three scenes where a morph runs from one scene into the next. The collection is chosen
so that every pair of values across the dimensions below occurs in at least one scene (pairwise coverage): a model
that handles every scene has met each combination of topic, content, animation, language, text amount and look
specificity at least once.

The content is real: facts and numbers carry their source in the scene's `#notes`, and every look is written the way
a demanding designer would write it, from no instruction at all to instructions that are deliberately hard to meet.

## Coverage matrix

The matrix between the markers is read by [coverage.mjs](coverage.mjs); each row is one dimension and its values.

<!-- matrix:start -->

| dimension | values |
|-----------|--------|
| topic | engineering, science, history, finance, product, teaching, personal, policy |
| content | statement, headline, numbers, chart, diagram, timeline, table, code, quote, list, illustration, map |
| anim | none, reveal, build, morph-shape, morph-scenes, counting, chart-morph, camera, typo-motion, distortion |
| lang | en, de |
| amount | one-word, normal, dense |
| look | none, vague, exact, hard |

<!-- matrix:end -->

What the values mean:

| dimension | value | meaning |
|-----------|-------|---------|
| topic | finance | finance or data reporting |
| topic | product | a product launch |
| topic | teaching | teaching one concept |
| content | statement | a single statement, one line on its own |
| content | headline | a headline with a subtitle on its own line, never inside the heading |
| content | numbers | numbers or stats as the subject |
| content | illustration | an image-like illustration the model draws |
| content | map | a map-like layout: places, regions, routes |
| anim | none | a static scene, no steps |
| anim | reveal | parts appear on a click |
| anim | build | a figure or text assembled step by step |
| anim | morph-shape | one shape morphs into another between states |
| anim | morph-scenes | elements carry over and morph from one scene into the next |
| anim | counting | a number counts up or down to its value |
| anim | chart-morph | one chart morphs into another chart |
| anim | camera | a camera moves over one continuous canvas |
| anim | typo-motion | the letters themselves move |
| anim | distortion | emphatic distortion: crooked, glitching, melting, shaking |
| lang | de | German, with long compounds and umlauts |
| amount | one-word | one word or one number on screen |
| amount | dense | a full screen: many rows, lines or labels |
| look | none | no `look` anywhere in the scene |
| look | vague | a mood or feeling, no measurements |
| look | exact | exact colours, positions, sizes, timings |
| look | hard | contradictory, extreme or technically hard instructions |

## Tiers

Each file states its tier in a `// tier:` line. The smoke tier is the smallest set of scenes that still carries every
value of every dimension at least once; it runs on each change with a cheap model. The full tier is every file and
carries every pair; it runs before a release. The complex tier is the complete talks in [talks/](talks/): each is
one file with a file-level look, chapters with their own looks, elements carried across several scenes, a stretch on
one continuous canvas, very full and nearly empty scenes, and looks that conflict between levels on purpose. Each
talk has one `// tags:` line for the whole talk and an edit script beside it (see below); it runs before a release.

Scenes and spans carry Typst labels (`<name>`) as their ids. The same label on spans in several scenes marks one
element that carries over and morphs from scene to scene.

## Edit scripts

`talks/<name>.edits.json` is an ordered list of edits applied one after the other to the talk: a word edit, a look
edit at span, state, scene, chapter or file level, inserting, removing or moving a scene, adding a `#state`, and
translating every word to the other language. Each edit says which scenes it may regenerate (`regenerates`), which
scenes must keep their result unchanged (`mustNotRegenerate`) and which ids must still exist afterwards
(`idsStay`). Text edits name an exact `find` string that occurs once in the talk at that point and its `replace`.

## Tags

Each scene states its values in a `// tags:` line at the top of its file, one line per scene in the order the scenes
appear. A scene may carry several values of one dimension (a scene that counts a number and then morphs a chart is
both `counting` and `chart-morph`); every combination of its values counts as covered.

```typst
// tier: full
// tags: topic=science content=chart,numbers anim=counting,chart-morph lang=en amount=normal look=exact
```

## Checking

```sh
node bench/coverage.mjs            # prints every value smoke misses and every pair full misses, exits 1 if any
node bench/coverage.mjs --counts   # also prints how many scenes carry each value
```

Every file parses with zero errors in `typst-syntax` 0.15 (checked with [proto/parser-probe](../proto/parser-probe),
which takes several files) and is formatted with typstyle at 100 columns.
