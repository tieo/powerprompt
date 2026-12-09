# Reference collection: excellent animated presentations and presentation-like pieces

Purpose: (a) seed benchmark scenes with real ideas, (b) give the beauty judge high-quality references.

## Method and legend

Search ran through the websearch MCP and Neuland (`read`, `search`). Verification tags per entry:

- `[R]` the page itself was read through Neuland; animation facts come from its text, code or descriptions.
- `[S]` known only from a secondary page or a search snippet that was read; the primary piece was not opened. Treat technique statements as the secondary source's claim.
- `[U]` could not be verified from a page read; listed because it is a well-known reference, technique column left generic.

Screenshot column: every entry is a public web page or public documentation, so a screenshot for internal judging reference is feasible. The collection is for internal use, not for redistribution; this is a practical note, not legal advice. Pages behind consent walls or paywalls are marked.

Not covered (searched but not verified, or not reached): Pitch/Gamma/Tome galleries, Awwwards and CSS Design Awards listings (only snippets seen), the Rosling "200 countries" talk video, Apple keynote videos themselves (only tutorials and the Apple Slides gallery seen), TED-style talks. Neuland also had an outage at the start of the run.

## Entries

Columns: id, title, author/source, URL, topic, content kinds, animation techniques, why excellent, verification, screenshot.

### A. Scrollytelling journalism and visual essays

**E01 Snow Fall: The Avalanche at Tunnel Creek**, The New York Times (John Branch; design Andrew Kueneman; graphics Jeremy White), https://www.nytimes.com/projects/2012/snow-fall/index.html
Topic: avalanche reconstruction. Content: long text, photos, aerial video, terrain simulation. Techniques: full-bleed media held in place while text scrolls over it; each chapter opens on a visual acting as a title card; LIDAR terrain model drives flyover animations. Excellent: media is part of the sentence flow, not sidebar furniture. `[S]` (scrollytelling.ai, kopfundstift.de). Screenshot: public page (NYT, may need cookie consent).

**E02 Firestorm: The story of the bushfire at Dunalley**, The Guardian (Jon Henley, Guardian Interactive), https://www.theguardian.com/world/interactive/2013/may/26/firestorm-bushfire-dunalley-holmes-family
Topic: bushfire survival. Content: video, stills, testimony, text. Techniques: chaptered acts, each opening on full-width footage with ambient sound; scroll moves between film, stills and text. Excellent: slow scrolling gives a documentary, fast scrolling gives an article. `[S]`. Screenshot: public.

**E03 A Game of Shark and Minnow / The Russia Left Behind**, The New York Times 2013, nytimes.com newsgraphics URLs (not opened). Topic: South China Sea shoal; road trip St Petersburg to Moscow. Content: map, photos, text. Techniques: narrative bound to a map; scrolling down the page equals travelling down the highway. Excellent: scrollbar maps onto something the story already has (distance). `[S]`. Screenshot: public, consent wall likely.

**E04 The Boat**, SBS (artist Matt Huynh, writer Nam Le), https://www.sbs.com.au/theboat/
Topic: refugee boat fiction. Content: hand-painted illustration, animation, sound. Techniques: 222 hand-painted illustrations, 59 animated sequences; scroll drives a frame index so brush strokes accumulate, water rises, the boat pitches. Excellent: reader pace is the playback rate. `[S]`. Screenshot: public.

**E05 What's Really Warming the World?**, Bloomberg 2015 (Eric Roston, Blacki Migliozzi), https://www.bloomberg.com/graphics/2015-whats-warming-the-world/
Topic: climate attribution. Content: one line chart plus text steps. Techniques: one sticky chart, series drawn one hypothesis at a time as each text step enters view, each failing to match the observed record. Excellent: an unreadable eight-series chart becomes legible by ordering. `[S]` (secondary page could not open it either: site refused automation). Screenshot: public, may block bots.

**E06 Apple AirPods Pro product page**, Apple, https://www.apple.com/airpods-pro/
Topic: product. Content: video, 3D renders, short copy. Techniques: product pinned in viewport, scroll-indexed states, cutaway reveals internal components, 15 inline videos (secondary report); School of Motion adds: 3D renders rotate as you scroll, specs fade in, one animated message per viewport. Excellent: one idea per state, full viewport each. `[S]` x3 (scrollytelling.ai, kopfundstift.de, schoolofmotion.com). Screenshot: public.

**E07 NRK: The man who wasn't missed**, NRK Visuelle Historier, linked from developer.chrome.com/blog/nrk-casestudy
Topic: man dead in his flat for nine years. Content: illustration only. Techniques: scroll-driven illustration where night falls and the lights of a multi-storey building switch on progressively until one apartment remains unlit. Excellent: carries a story with no photos. `[R]` (case study text). Screenshot: public.

**E08 NRK: Permafrost**, NRK, same case study.
Content: short texts over full-screen visuals. Techniques: title page built like a film poster, scroll animates the text up and out; sections use `fade-up` bound to a view timeline (`animation-range: entry 100% exit 100%`). Excellent: opening mirrors a film sequence. `[R]`. Screenshot: public.

**E09 NRK: Sick leave ("Sjukt sjuke")**, NRK, same case study.
Content: headline typography plus illustrations. Techniques: each letter of the title is its own span with its own scale and rotation values, animated by a ViewTimeline between contain 30% and contain 70%. Excellent: the headline itself signals "not the usual number story". `[R]`. Screenshot: public.

**E10 NRK: Kids in institutions**, NRK, same case study.
Content: next-read recommendation row. Techniques: swipeable scroll-snap row; opacity 0.3 to 1 to 0.3 per item by inline ViewTimeline so the centred item is in focus and the rest dim. Excellent: one recommended item, others still reachable. `[R]`. Screenshot: public.

**E11 NRK: Budget**, NRK, same case study.
Content: personal tax share as one blue bar. Techniques: bar scaled from `1 0.2` to `1 3` by scroll, then released into time-driven staggered animations (33 ms per item) that split it into budget items. Excellent: turns an incomprehensible total into a personal split. `[R]`. Screenshot: public.

**E12 The Pudding: Dicing an Onion, the Mathematically Optimal Way**, Andrew Aquino with Russell Samora and Jan Diehm, https://pudding.cool/2025/08/onions/
Topic: geometry of dicing. Content: onion cross-section as concentric circles, sliders, toggles, results table. Techniques: slider for number of cuts changes the diagram and a live standard-deviation readout with a quality label ("excellent uniformity"); "explode" toggle separates pieces; cut type switches vertical to radial; each letter of the title shown as an onion-styled glyph; table of all 19,320 combinations reduced to optimal rows. Excellent: a tiny model, every claim manipulable. `[R]`. Screenshot: public.

**E13 The Pudding: Afterlife of Pi / Lo-Pi Radio**, https://pudding.cool/ (homepage read; pieces #227, #228)
Topic: 150-year history of pi digits; live lo-fi music generated from pi digits. Content: history visual, audio. Techniques: not opened; homepage description only. Excellent: data becomes sound. `[R]` homepage description only. Screenshot: public.

**E14 The Pudding: Kevin Bacon / Dear Santa / Birthday effect / Democracy in Congress**, https://pudding.cool/ (#226, #230, #204, #212)
Topics: degrees of Kevin Bacon; 52,109 letters to Santa; death on birthdays; every use of "democracy" in Congress. Techniques: not opened; homepage descriptions only. Useful as topic seeds with a single counting hook each. `[R]` descriptions only. Screenshot: public.

**E15 The Pudding: Strangers talking / Loneliness video**, https://pudding.cool/ (#207, #206)
Topic: hundreds of strangers talking for 30 minutes with tracked mood; six-minute data video on loneliness. Content: video-like data piece. Techniques: not opened. `[R]` descriptions only. Screenshot: public.

**E16 The Pudding: NYC Street View / Musical motifs / Kids' book animals**, https://pudding.cool/ (#209, #213, #208)
Topics: search every visible word on New York streets; how musicals use motifs; gendering of animals in children's books. Techniques: not opened. `[R]` descriptions only. Screenshot: public.

**E17 The Pudding: Happy map**, https://pudding.cool/2026/02/happy-map/
Topic: 100,000 moments of human happiness on a map. Page read returned only "Loading Map..." (JS map not rendered by the reader). `[R]` description only; map interaction unverified. Screenshot: public (needs a real browser).

**E18 The Pudding: Walkachusetts**, https://pudding.cool/2025/10/walk/
Topic: journal of a very long walk home. Techniques: reader "walks" by scrolling across Massachusetts (kopfundstift.de). `[S]`+homepage description. Screenshot: public.

**E19 Reuters Graphics: 2025 Year in Graphics**, https://www.reuters.com/graphics/REUTERS-GRAPHICS/2025/myvmqrnmdvr/
Topic: a year of explainers. Content: maps, charts, illustrated stories, quizzes. Page read lists about 100 titles, e.g. "32 seconds to disaster: Final moments of Air India flight 171", "The true size of Africa", "How a supershear quake tore through Myanmar", "Gaza's shattered landmarks", "Where does the US get its goods? Take our quiz", "Why Met Gala looks have gotten bigger and bolder". Techniques per piece not opened. Excellent: a topic bank of what a top graphics desk chooses to animate. `[R]` index only. Screenshot: public, consent wall.

**E20 WDR: A45, Die kaputte Autobahn**, WDR (built with Pageflow), https://kopfundstift.de/scrollytelling-storys-multimedial-erleben/ (described there)
Content: full-screen scenes, video, photos, text. Techniques: full-screen scene changes while scrolling. German. `[S]`. Screenshot: public.

**E21 NBC News: Detroit Segregation Wall**, NBC News, named in kopfundstift.de
Content: charts. Techniques: diagrams rotate in 3D while scrolling; won a Webby (per source). `[S]`. Screenshot: public.

**E22 If the Moon Were Only 1 Pixel**, Josh Worth, named in kopfundstift.de
Topic: scale model of the solar system. Techniques: the page scrolls very long so empty space between bodies is felt. `[S]`. Screenshot: public.

**E23 Rijksmuseum: A pink history; EU: How EU laws are made; UCL: The Library of Lost Maps; Handelsblatt: Greyhound vor dem Aus; item24: item in motion**, named in kopfundstift.de
Content: object/image and text alternation (Rijksmuseum), step-by-step legislative process (EU), maps (UCL), picture runs (Handelsblatt), B2B machinery (item24). German source for all. `[S]`. Screenshot: public.

**E24 Spiegel Datenlese: Das Wachsen und Schrumpfen der Regionen (175 Jahre im Zeitraffer)**, DER SPIEGEL 2014, https://www.spiegel.de/wissenschaft/mensch/interaktive-animation-das-wachsen-und-schrumpfen-der-regionen-a-940442.html
Topic: regional population over 175 years. Title says "interaktive Animation", "Zeitraffer". Page body did not render in the reader. `[R]` title and credits only. Screenshot: public archive, print licence notice.

**E25 DIE ZEIT Scrollable Content**, https://www.turi2.de/aktuell/die-zeit-verlaengert-ihre-titelstorys-kuenftig-mit-scrollytelling-ins-netz/
Content: print cover stories extended online with images, video, charts, mobile-first. `[S]` (snippet). Screenshot: n/a (concept), public examples exist.

### B. Explorable and data-animation

**E26 Why Momentum Really Works**, Gabriel Goh, Distill 2017, https://distill.pub/2017/momentum/
Topic: optimisation. Content: equations, many small interactive figures. Techniques: sliders for step size and momentum with live convergence plots; phase diagram of a damped oscillator ("weight on a spring"); hero contour plot; per-eigenvector error curves; fully readable text around each figure. Excellent: every claim is next to a figure you can push. `[R]`. Screenshot: public.

**E27 Gapminder Tools (Bubbles)**, Gapminder / Vizabi, https://www.gapminder.org/tools/
Topic: income vs life expectancy. Content: bubble chart. Techniques: bubbles for countries sized by population, coloured by region, x/y axes switchable, Play over time, trails, selection, "increase text size for presentation" option; also ranks, maps, trends, ages views of the same data. Excellent: one dataset, six views, play button as the narrative. `[R]`. Screenshot: public.

**E28 Up and Down the Ladder of Abstraction**, Bret Victor, https://worrydream.com/LadderOfAbstraction/
Topic: abstraction in design. Snippet: interactive essay with small interactive playables; walks from one concrete case to an abstract representation by abstracting over a variable. `[S]` snippet only. Screenshot: public.

**E29 Explorable Explanations hub**, Nicky Case and community, https://explorabl.es/
Topic: learning through play. Page read: manifesto text and categories (subjects, make-your-own, all). Gallery loads by script. `[R]` hub text. Screenshot: public.

**E30 The Evolution of Trust**, Nicky Case, https://ncase.me/trust/
Topic: game theory. Page read returned only "loading..." and translation links. Technique content `[U]`. Screenshot: public (needs a real browser).

**E31 3Blue1Brown: Essence of Linear Algebra**, Grant Sanderson, https://www.3blue1brown.com/lessons/eola-preview/
Topic: linear algebra as spatial transformations. Page read: lesson 0, 5 Aug 2016, "introduction to a series on visualizing core ideas of linear algebra". Search snippets: 15 videos; builds matrix multiplication as composed transformations of space. Techniques named by secondary sources: grid and vectors transforming in place. `[R]` page meta, `[S]` snippets. Screenshot: public.

**E32 Manim Community example gallery**, https://docs.manim.community/en/stable/examples.html
Content: code plus rendered output. Read examples with concrete behaviour: `SineCurveUnitCircle` (dot orbits a circle while a sine curve draws itself, with connecting lines redrawn each frame); `OpeningManim` (LaTeX title written, transformed, then a number plane drawn and warped by a non-linear function); `FollowingGraphCamera` (camera frame scales and tracks a dot along a curve, then restores); `MovingZoomedSceneAround` (a magnifier frame pops out as an inset); `MovingFrameBox` (a framing rectangle replacement-transforms from one term of an equation to another); `PolygonOnAxes` (rectangle under a hyperbola keeps area while the point slides); `ThreeDCameraRotation` (ambient camera orbit). `[R]`. Screenshot: public docs, MIT licence stated.

**E33 Motion Canvas**, https://motioncanvas.io/
Content: code. Techniques read: generator functions describing animation step by step (`yield* circle().scale(2, 0.3)`), `waitUntil('event')` for audio sync, `all(...)` for parallel moves, duration and easing instead of keyframes, live preview via Vite. `[R]`. Screenshot: public.

### C. Slide frameworks and tools

**E34 reveal.js demo**, Hakim El Hattab, https://revealjs.com/demo/
Features read: Auto-Animate (matching elements animate across slides), vertical nested slides, overview mode (Esc), zoom into any element (Alt+click), fit-text auto-sizing, fragment styles (grow, shrink, fade variants, highlight colours), six transition styles, image/video/GIF/iframe backgrounds with background transitions, parallax backgrounds, speaker view, PDF export. `[R]`. Screenshot: public.

**E35 Slidev showcase**, https://sli.dev/resources/showcases
Talks listed: "Reverse Engineering Denuvo in Hogwarts Legacy" (Navaja Negra 2025), "Hacker Numerology" (LASCON 2024), "Composable Vue" (Anthony Fu, VueDay 2021), "Diablo Health Orb Shader", "Git's Most Wanted", "Introduction to SVG", "Taming Dependency Chaos for LLM in K8s" (KubeCon 2025 China) and about 25 more. Developer-conference decks with code, shader demos and diagrams; individual decks not opened. `[R]` list. Screenshot: public repos, licences vary per deck.

**E36 Keynote Magic Move**, Apple, https://education.apple.com/learning-center/T024609A-en_US
Snippet: Magic Move moves, resizes and rotates objects between slides, e.g. "sail a ship across the globe". MacMost: duplicate a slide and change the copy to define start and end. `[S]`. Screenshot: tutorial page public.

**E37 PowerPoint Morph transition**, Microsoft; tutorials at https://www.xelplus.com/powerpoint-morph-transition/ and https://www.power-up.training/lesson/morph-wow-projects/
Snippets: zoom into a picture, spotlight one person, animate a timeline, photo albums, Ken Burns, photo pan, carousel. `[S]`. Screenshot: public tutorials.

**E38 Apple Event bento summary slides**, https://apple-summary-slides.rickyzhang.me/ and https://appleslides.com/
Snippet: gallery of the "bento" summary slides Apple made for WWDC and events. Page read returned only a loading shell. `[S]` snippet. Screenshot: public.

### D. Motion-led web design and kinetic type

**E39 Epic**, https://epic.net (via School of Motion). Bold type that shifts and morphs on scroll; case studies load with images sliding from unexpected angles, text reveals with precise timing; negative space and pacing. `[R]` (review page). Screenshot: public.

**E40 Dropbox Brand Guidelines**, https://brand.dropbox.com (via School of Motion). Animation as teaching: illustrations bounce, colour transitions demonstrate the palette, UI components animate to show correct use. `[R]` review. Screenshot: public.

**E41 Lusion**, https://lusion.co. WebGL scene reacts to the mouse and morphs while scrolling to reveal project thumbnails. `[R]` review. Screenshot: public (WebGL).

**E42 Active Theory**, https://activetheory.net. Full-screen WebGL, geometric shapes morph with interaction, projects reveal like trailers. `[R]` review. Screenshot: public (WebGL).

**E43 Unseen Studio**, https://unseen.co. Hover on the logo opens full-screen navigation with animated project previews; thumbnails scale and reveal on hover; page transitions. `[R]` review. Screenshot: public.

**E44 Rive**, https://rive.app. Character animations react to scroll position and cursor. `[R]` review. Screenshot: public.

**E45 Uncommon Studio / Eszter Bial portfolio / BDSN Club**, https://uncommonstudio.com.au, https://eszterbial.com, https://bdsn.club. Staggered grid entrance and page transitions; restrained minimal reveals; a gallery of experimental cursor and generative pieces. `[R]` review. Screenshot: public.

**E46 Obys: grids03 interlude**, https://grids03.obys.agency (via save.design). A long pinned interlude reveals "GRIDS ARE JUST TOOLS POWERFUL" one word at a time while letters tumble out of each word on scroll. `[R]`. Screenshot: public.

**E47 Save Design kinetic typography catalogue**, https://save.design/elements/kinetic-typography
Taxonomy read: split reveal (line or letter from behind a mask), scroll-driven type (scale, slide, stretch), cursor-reactive type, oversized static type, variable-font motion. Examples seen: text used as a halftone to draw human silhouettes (instagram.com), layered serif type over a generative ASCII globe (dragonfly.xyz), glyph construction with Bezier handles and coordinate labels (designweek.co.uk), a triangle built from tapered stacked words (format.obys.agency). `[R]`. Screenshot: public sites; the catalogue itself is a paid library (page shows 16 of 77).

**E48 Codrops typography tutorials**, https://tympanus.net/codrops/tag/typography/
Titles read: "Choreographing Kinetic Typography on Scroll with GSAP"; "Typography That Leaves a Trace: Scroll-Driven Ghost Trails" (rippling letters with outlined copies, Canvas 2D, GSAP, Three.js); "WebGPU Gommage Effect: Dissolving MSDF Text into Dust and Petals" (noise-driven dissolve, petal particles, bloom); "Creating 3D Scroll-Driven Text Animations"; "Interactive Text Destruction" (letters explode into shapes); "Scroll-based SVG Filter Animations on Text"; "Building an On-Scroll 3D Circle Text Animation". `[R]` titles and one-line descriptions. Screenshot: public.

## Scene ideas

Form: topic | content | animation | the idea. Ideas are proposals inspired by the credited entry's technique, not claims about the entry. All are expressible as slides of a presentation.

1. Optimizers | convex bowl plot, two dots | step size and momentum sliders re-run descent paths live | A slide where one hero plot has two sliders and the path redraws as they move (E26)
2. Oscillation | spring weight, phase diagram | the weight bounces while its position-versus-velocity curve draws in sync | Pair a physical animation with its abstract diagram drawing together (E26)
3. Why error slows | stacked error curves per component | fast components fade out leaving a slow tail | Colour-coded curves peel away one by one as a narrator point is made (E26)
4. Wealth and health | bubble chart, country labels | bubbles play through decades with trails, one country highlighted and the rest dimmed | The classic time-play bubble slide with a spotlight on one bubble (E27)
5. One dataset six views | same data as bubbles, ranks, map, trends | bubble chart reshapes into a ranked bar list, then a map | A "view switch" slide where marks keep identity while the layout changes (E27)
6. Axis swap | scatter plot | x axis variable changes and every point glides to its new position while the axis rescales | Metric switcher animation with eased point travel (E27)
7. Dicing math | concentric circles | cut lines sweep in, pieces separate with an explode toggle, deviation readout climbs and falls | Interactive-feeling diagram where a counter changes with each cut (E12)
8. Title as object | big title | each letter is replaced by an themed glyph (onion, key, coin) | Hero title where letters are illustrated objects (E12)
9. Optimal table | ranked table | rows reorder by score and the best row is highlighted | Leaderboard morph after a long exploration (E12)
10. Night falls | illustrated apartment building | windows light up one by one until a single dark window remains | Scroll or time-driven lights-out sequence to make a quiet emotional point (E07)
11. Film-poster opener | title, tagline | title slides up and out while short texts appear over full-screen visuals | Cinematic intro slide that reads as a poster, then dissolves into the talk (E08)
12. Section fade-up | long text sections | each section fades and rises as it enters the centre of the screen | Reading-pace reveal for text-heavy slides (E08)
13. Letters with own weight | single headline | each letter scales and rotates by a different amount in sequence | Playful headline whose letters tilt out of line to carry tone (E09)
14. Dimmed carousel | next-topic cards | centred card at full opacity, neighbours at 30 percent, swipe to move focus | Closing "what next" slide with a recommended card (E10)
15. Personal budget bar | single bar, line items | bar stretches tall, then splits into stagger-timed pieces | Show one total splitting into parts as if it belonged to the viewer (E11)
16. Walk the distance | route line, markers | a marker advances along a long route as the narration moves | Journey slide where progress is the distance travelled (E18, E03)
17. Highway scroll | road, towns | towns pass by on a vertical road as steps advance | Process as a drive, with each stop a step (E03)
18. Map as argument | shoal map, claimants | claimant borders pulse in sequence | Geography-first slide where each actor lights up as named (E03)
19. Hypothesis elimination | one chart, six candidate lines | each candidate line draws, fails to match the target line, and fades | Show competing explanations dying against the data (E05)
20. Sticky chart steps | one fixed chart, text steps | the chart state changes per text step | Standard chart-plus-steps scene for any metric story (E05)
21. Brush-stroke story | illustrated scene | strokes accumulate, water rises, boat pitches, tied to progress | Illustrated narrative where drawing speed equals reading speed (E04)
22. Chaptered film | full-width video, ambient sound, text | chapter title cards over footage, text slides between acts | Documentary-style chapter structure for a longer talk (E02)
23. Terrain flyover | 3D terrain | camera flies over relief with annotation labels pinned | Location slide with a camera move over data-driven terrain (E01)
24. Pinned media, moving text | photo, paragraphs | photo holds, paragraphs glide across it | The classic text-over-pinned-image slide (E01)
25. Pinned product cutaway | product render | product stays centred, outer shell fades to reveal inner parts, one callout per state | Product teardown slide (E06)
26. Scrubbed spin | product frames | rotation tied to progress, spec text fades between angles | Product rotation with one fact per angle (E06)
27. 3D rotating chart | bar chart | the chart rotates to expose the hidden side as the story advances | Chart that turns to show what the first view hid (E21)
28. Scale of space | solar system | camera travels a very long empty distance, planets appear at true spacing | Scale slide where emptiness is the point (E22)
29. Object and text alternation | museum objects | object image, caption, next object, with a colour theme per object | Collection tour slide with a colour-led thread (E23)
30. Law as steps | process diagram | each stage of a legislative path lights up and the document token moves along it | Bureaucratic process made a moving token (E23)
31. Population time lapse | map of regions | regions grow and shrink across 175 years with a year counter | Regional change over time with a running year (E24)
32. Cover story extended | print-style cover | cover splits into scrollable story cards | Magazine cover that opens into a story (E25)
33. Years in graphics | grid of 12 month tiles | each tile expands into its stories with a one-line summary | Year-in-review slide with expanding month tiles (E19)
34. Time-to-disaster | cockpit timeline | clock counts 32 seconds with events marked | Minute-by-minute timeline for an incident review (E19)
35. True size | world map | a shape drags over the map and rescales to show real size | Map distortion corrected live (E19)
36. Quiz slide | quiz question, answers | answer bars fill after a choice | Audience quiz that reveals a surprising distribution (E19)
37. Counting hook | single number, 52,109 | number counts up while example items fall in | One counting hook per slide, with samples spilling out (E14)
38. Digits become music | digit stream, waveform | digits scroll while a waveform and notes appear | Data turned into a visible audio signal (E13)
39. Word search the city | street photo, word | a detected word box appears on signs as the search term types | Search-the-world slide with highlighted boxes (E16)
40. Mood tracking | video grid, mood line | line draws under a row of faces as time advances | Parallel video plus data line (E15)
41. Ladder of abstraction | one concrete diagram | a variable becomes a slider, then a range of curves, then a formula | Slide sequence that abstracts a number step by step (E28)
42. Play to learn | tiny simulation | viewer-style controls shown as animated cursor demonstrating | Auto-playing demo with a ghost cursor (E29)
43. Linear map as grid | 2D grid, basis vectors | the grid shears and rotates while basis arrows follow | Transformation shown on a grid with vectors riding along (E31, E32)
44. Composition | two transformations | first grid warp, then second, then both merged into one | Compose two changes into one result (E31)
45. Sine from circle | circle, wave | dot orbits and a curve draws sideways in sync | Cycle to wave unrolling (E32)
46. Camera follows | curve, dot | camera zooms in and tracks a point along a curve then zooms out | Tracking-camera slide on a long line (E32)
47. Zoom inset | image, magnifier | magnifier frame grows and pops out as a larger inset | Detail callout as pop-out magnifier (E32)
48. Highlight hop | equation | a frame jumps from one term to another with a replacement transform | Equation walk-through by moving a frame (E32)
49. Area stays constant | hyperbola, rectangle | rectangle corner slides along curve while area stays equal | Invariant visualised by a moving shape (E32)
50. Orbiting camera | 3D axes, surface | camera orbits slowly then returns to start | 3D plot reveal (E32)
51. Code-timed animation | circle | scale, wait for event, move and recolour in one chain | Narration-synced beat structure (E33)
52. Parallel then sequence | shapes | moves run together, then one fades | Choreography showing parallel and serial steps (E33)
53. Auto-animate rename | code or UI before and after | matching elements slide between slides | Before and after of a refactor by matching elements (E34)
54. Zoom to element | busy diagram | click zoom into one part and back | Detail dive from an overview diagram (E34)
55. Overview grid | many slides | all slides shrink into a grid, one grows back | Agenda slide that is the deck overview (E34)
56. Video background | looped footage | text over looped video with a transition style named in the demo | Atmospheric opener (E34)
57. Fit text | one phrase | text scales to fill the slide | Poster statement slide (E34)
58. Nested depth | slide with sub-slides | vertical drill-down under a horizontal topic | Optional deep dive reachable below a topic (E34)
59. Conference talk deck | shader demo plus code | code blocks highlight line by line beside a live shader | Developer talk with line-by-line code reveal (E35)
60. Ship across globe | map, ship | an object travels across a globe between slides | Magic Move style journey between slide states (E36)
61. Duplicate and change | two slides | object resizes and moves between identical layouts | Simple continuity: same objects, new arrangement (E36)
62. Spotlight | group photo | the frame darkens except for one person | Team introduction with a spotlight (E37)
63. Timeline morph | timeline bar | markers slide into place as dates advance | Roadmap that builds itself (E37)
64. Ken Burns | photo | slow pan and zoom with caption fades | Photo story slide (E37)
65. Bento summary | grid of 6 feature tiles | tiles pop in with staggered scale, one enlarges | Feature-summary bento slide (E38)
66. Type-led hero | huge headline | headline pans and the weight changes as scrolling or time advances | Typographic opener with no imagery (E39, E47)
67. Brand motion proof | palette, logo | colours swap into the palette in motion with example components animating | A style-guide slide where the system demonstrates itself (E40)
68. Cursor-reactive 3D | abstract 3D scene | scene shifts with a simulated pointer path | Ambient hero (E41, E42)
69. Hover reveal | project thumbnails | thumbnails scale up and reveal on hover or on a timer | Portfolio grid with highlight cycle (E43)
70. Stagger grid | project grid | tiles enter in staggered sequence | Rhythmic grid entrance (E45)
71. Word at a time | long statement | pinned text reveals one word at a time while letters tumble out | Manifesto slide revealed word by word (E46)
72. Split reveal | headline | lines slide up from behind a mask | Standard premium title reveal (E47)
73. Halftone portrait | text as texture | dense text forms a silhouette | Quote slide where the typography forms the person (E47)
74. ASCII globe | globe | generative character globe rotates behind serif text | Technical-elegant hero (E47)
75. Glyph construction | one letter | Bezier handles and coordinates appear around the glyph outline | Type education or brand slide showing how a letter is built (E47)
76. Ghost trails | letters | letters ripple and leave outlined trails | Scroll-driven trail effect for a statement (E48)
77. Dust dissolve | text | text dissolves into dust and petals | Transition between sections by dissolving the previous title (E48)
78. Exploding letters | text | letters burst into shapes on interaction | Chapter end beat (E48)
79. 3D text circle | circular text | ring of text rotates in 3D with scroll | Cyclic process slide on a rotating ring (E48)
80. SVG filter text | headline | scroll drives a distortion filter on the text | Liquid headline transition (E48)

Ideas count: 80.

## Strongest references for the beauty judge

Chosen for concrete, readable technique plus breadth of kinds: E26 (Momentum), E27 (Gapminder), E12 (Onions), E07 to E11 (NRK set, one entry each with code-level detail), E32 (Manim), E34 (reveal.js), E46/E47 (typography), E39 to E45 (motion-led sites).
