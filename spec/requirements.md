# powerprompt requirements

Three layers, each tracing to the one above: what the user said (S), the needs behind it (N), and testable
requirements (R) in EARS form. Statements come from the user's own messages only, never from an assistant's answer.
Quotes are verbatim apart from removed workplace paths and names.

States: live, built, open, decide (waits on the user), candidate (possible solution, built only when a finding asks
for it), rejected (kept so it is not offered again).

## S: statements

| id | statement | his words | source | state |
|----|-----------|-----------|--------|-------|
| S1 | The source is a prompt that can be rerun later and run on several models to compare them | "i kinda want the source to be like a prompt we can use later again (and also we can compare different models)" | Copilot chat 2026-12-09 | open |
| S2 | The user owns the words, the tool owns the visuals | "i don't want you to use your own language on anything. you own the visuals and how we transfer" | Copilot chat 2026-12-09 | open |
| S3 | Source on the left, result on the right | "i kinda want on the left my prompt and on the right the result" | Copilot chat 2026-12-09 | open |
| S4 | The presentation is living, doubles as documentation and exports to Confluence | "the presentation should be living and also work as documentation later and best be easily exportable or in wiki importable (confluence)" | Copilot chat 2026-12-09 | open |
| S5 | The documentation version holds a subset and can be in another language | "not everything needs to be in the final document, and the final document also should be german too" | Copilot chat 2026-12-09 | open |
| S6 | Results must be beautiful, animated and concise | "the result needs to be as beautiful as possible ... i want beauty, animations, consiseness etc" | Copilot chat 2026-12-09 | open |
| S7 | Little text, many animations | "i want you to use less text, more animations"; "i want you to barely use any text" | Copilot chat 2026-12-09 | open |
| S8 | Morphs, never fades | "if anything they should be morphs but not these weird fades" | Copilot chat 2026-12-09 | open |
| S9 | AI pulls to the mean; exact where sure, explore where unsure | "the default of an ai is always towards the mean ... do i 100% know what i'm doing ? then be exact. do i want to want to consider what the best approach is? ask and let it explore/research" | Copilot chat 2026-12-09 | open |
| S10 | Regenerating must not waste tokens and the model must be settable | "how do we manage the recreating? and how to not waste tokens there especially? how do we set the model?" | Copilot chat 2026-12-09 | open |
| S11 | An open source project at tieo/powerprompt, kept apart from the talks made with it | "upload a github repo to tieo/powerprompt"; "think about how to separate the project and the thing" | Copilot chat 2026-12-09 | built (repo exists) |
| S12 | Not tied to one renderer; a picker of visual directions | "can we also not pin that thing?"; "maybe long term we can also kinda make a picker for different dircetions" | Copilot chat 2026-12-09 | open |
| S13 | Rules sit in three tiers: general, project, chapter or slide | "whats general rules etc that should be in powerprompt, whats project specific, whats chapter/slide specifc" | Copilot chat 2026-12-09 | open |
| S14 | Outputs include PDF, PowerPoint and Confluence | "an adapter can then also be pdf, powerpoint, confluence etc" | Copilot chat 2026-12-09 | open |
| S15 | Static outputs show every important animation state as a reel with an explanation | "maybe have like a picture slit ... picture reel of every important state with an explanation" | Copilot chat 2026-12-09 | open |
| S16 | The LLM source is pluggable: chat, APIs, subscriptions through Claude Code or T3 Code, CLIProxyAPI | "we should also be pluggable for what source we use for our llms ... everything should be possible basically" | Copilot chat 2026-12-09 | open |
| S17 | Core point: the user instructs in detail how the presentation looks | "the core point of this project is to enable the user to instruct in detail what the presentation is supposed to look like" | Copilot chat 2026-12-09 | open |
| S18 | Exact text is decided by the user; a text change updates deterministically | "so we can even decide the exact text etc. we can also use cheaper text or actually deterministic ways if we just update text" | Copilot chat 2026-12-09 | open |
| S19 | Bigger changes run a cheap model automatically or an expensive one on a button; a final export does a clean regenerate | "we can either use a cheap model automatically or we can make it only trigger after click on a button ... when we do a "final export" we can then manually trigger a clean regenerate that's not just diff based" | Copilot chat 2026-12-09 | open |
| S20 | Generate one slide, one chapter or everything; each slide, chapter or group can have its own look | "both should be possible because it might be wanted to have the different and slide or chapter or collection of a sildes specific look" | Copilot chat 2026-12-09 | open |
| S21 | It runs properly in VS Code, and may do more than this | "how can we make it so we make this properly with like in vs code or sth. and i'm not sure if thats all it should do btw" | Copilot chat 2026-12-09 | open |
| S22 | Research what already exists | "maybe theres something already existing that fits better, gives us more ideas and is just better for all this? research thoroughly online" | Copilot chat 2026-12-09 | open |
| S23 | VS Code highlights the source | "ok does vs code do highlighting for this?" | Copilot chat 2026-12-09 | open |
| S24 | Text and its visual are one element; the visual is an attribute | "shouldnt the text and the visuals be like one elment?"; "i feel like visual is kinda a attribute" | Copilot chat 2026-12-09 | open |
| S25 | Easy and clean; no YAML; no HTML comments | "needs to be easy and clean. yaml is bs"; "<!-- --> ffs ... I am annoyed you evne proposed it" | Copilot chat 2026-12-09 | rejected: YAML, HTML comments |
| S26 | Clear separation of the text that appears, how it appears and its style; any presentation possible | "we need a clear separation between what's text that should appear, how it should appear ... we need to be able to create any presentation, we don't wanna pin down anything too much!" | Copilot chat 2026-12-09 | open |
| S27 | A blank line is no separation; the syntax guides | "a line in between doesn't feel like separation. also i feel like the syntax should still kinda guide more" | Copilot chat 2026-12-09 | open |
| S28 | A real DSL with no repetition, never free text | "visual and text should not need to be written 10x same as step. do you know how a dsl works? this is again fucking free text" | Copilot chat 2026-12-09 | open |
| S29 | No whitespace syntax; a formatter runs over a clearly defined syntax | "i don't want whitespace based shit! i want sth that we can have a formatter go over with clearly defined syntax" | Copilot chat 2026-12-09 | rejected: tables, whitespace syntax |
| S30 | Avoid the words deck and slide | "i also try to avoid deck and slide" | Copilot chat 2026-12-09 | open |
| S31 | The user matters more than implementation convenience | "user is more important thtan our laziness" | Copilot chat 2026-12-09 | open |
| S32 | No arrow mappings, no backticks | "-> `smooth gray circle` what the fuck is this. also i don't want `'s" | Copilot chat 2026-12-09 | rejected |
| S33 | Each text entry has an optional style | "i think each text entry should have its own optional style" | Copilot chat 2026-12-09 | built (syntax) |
| S34 | Typst syntax, with its formatter and highlighter, also used to understand edits structurally | "lets orient ourselves around typst for all this"; "maybe we can also use the typst formatter and highlghiter ... we can understand stuff that way better"; "yes typst is perfect" | Copilot chat 2026-12-09 | built (syntax) |
| S35 | Current Typst, never a downgrade | "obviously dont downgrade" | Copilot chat 2026-12-09 | open |
| S36 | Preview: fork the Typst extension or not | "and now how do we do previewing? should we fork the typst extension?" | Copilot chat 2026-12-09 | decide |
| S37 | Use the Copilot seat that is already there | "well why doesnt it work? we have a seat here clearly!" | Copilot chat 2026-12-09 | open |
| S38 | Split view in VS Code too | "also where is the split?"; "and also this should be possible in vs code too!" | Copilot chat 2026-12-09 | open |
| S39 | No text is cut off | "g is cut off on the extended text" | Copilot chat 2026-12-09 | open |
| S40 | Typst values: a deliberate middle between free text and all of Typst; style is mostly free for the AI to interpret | "there is definitely a point between free text and doing exactly what typst does"; "the style is basically what i'd love to let the ai do but it needs to be relatively freely possible to set that" | Copilot chat 2026-12-09 | decide |
| S41 | No fixed slide types | "wait accent? hero? what is that? i don't want to have like fixed slides" | Copilot chat 2026-12-09 | open |
| S42 | Every term is understandable without explanation | "what even is compat?"; "what are all these providers?" | Copilot chat 2026-12-09 | open |
| S43 | States as an array, visual optional and second, literal text the quoted one (text stays in `[...]`, S58) | "could this also be an array or sth?"; "since visual would be optional, maybe we should put that second? and also text should be the one in "" if anything because it says "literal text"" | Copilot chat 2026-12-09 | decide |
| S44 | "Adapter" is called "output" | ""adapter" should be named "output"" | Copilot chat 2026-12-09 | open |
| S45 | Emphatic instructions are followed, not toned down | "i said crooked and its not crooked"; "it's literally just rotated a bit"; "its straight as fuck" | Copilot chat 2026-12-09 | open |
| S46 | An edit updates the preview | "i updated this but it doesn't update itself"; "also did not update!" | Copilot chat 2026-12-09 | open |
| S47 | Generation is fast and does not redo everything | "still takes too long i think. does it generate everything or what?" | Copilot chat 2026-12-09 | open |
| S48 | A good result is not lost by a later generation | "the previous animations was way better!" | Copilot chat 2026-12-09 | open |
| S49 | Navigation works | "why are the slides not advancing though?" | Copilot chat 2026-12-09 | open |
| S50 | Not fixed on slides; continuous morphs allowed | "why do we even fix on having slides maybe the user wants morph or whatever?" | Copilot chat 2026-12-09 | open |
| S51 | Nothing in the source is ignored | "why are things just ignored??" | Copilot chat 2026-12-09 | open |
| S52 | Docs and hints are general, not tailored to one example | "Group sequential inline build parts (e.g. word-by-word sentence completion). why are these instructions so over specific" | Copilot chat 2026-12-09 | open |
| S53 | Everything shipped is tested first | "HAVE YOU TESTED ANY OF THIS"; "why have you not noticed this before shipping?" | Copilot chat 2026-12-09 | open |
| S54 | Web deployable and a VS Code extension | "goal is web deployable + vs code extension" | T3 2026-12-09 | open |
| S55 | Works in VS Code Remote, with a debug cycle there | "i wanna have the vs code remote so don't know how we best handle the debug cycle there" | T3 2026-12-09 | open |
| S56 | Keep the syntax, redo the rest | "i like the syntax, the rest is shit. i also don't know if we should keep any of the code" | T3 2026-12-09 | open (S57: rewrite) |
| S57 | Rewrite: the old code is not kept | "a y" (to: keep code or rewrite, rewrite recommended) | T3 2026-12-09 | open |
| S58 | Words stay in `[...]`, instructions in `"..."`, but the states form still looks weird (S62: form B) | "2 ok but still find it weird how it looks here" (screenshot of the `#states` dictionary and tuple forms) | T3 2026-12-09 | decide |
| S60 | Requirements cover the product's whole life, not the first version | "the requirements are not just for the first version, rank by what you think in long term is to be dropped" | T3 2026-12-09 | open |
| S61 | An icon mixing PowerPoint's and Typst's | "we still need to get us an icon. i was thinking about a mix of pp and typ's ones" | T3 2026-12-09 | open |
| S62 | States form B: one `#state` per state, look as a named attribute before the text | "#state(look" | T3 2026-12-09 | open |
| S63 | One `look` instead of layout, static, highlight, style and the like | "should we even keep layout and static and highlight and style etc if we have look?" | T3 2026-12-09 | open (S64) |
| S64 | `look` replaces layout, static, highlight, style and the like; reveals are `#state` | "good" (to: one `look`, typed syntax only for `#state`, `#notes`, `lang`; reveals as `#state`) | T3 2026-12-09 | open |
| S65 | Every scene can animate | "and a scene is always animateable then?" | T3 2026-12-09 | open |
| S66 | Icon round 1: 5 (P with pie-chart bowl) and 6 (P with play-triangle counter) are closest, not yet convincing | "i like 5 and 6 a bit but not huge" | T3 2026-12-09 | open |
| S67 | Nothing the first session assumed is pinned, in particular that the model gets the source file 1:1 | "everything currently rests upon the assumption we just give the llm the file 1:1 right? thats not pinned down yet. do not pin down anything that the previous session assumed!" | T3 2026-12-09 | open |
| S68 | Icon: round 2 B candidate 4 (one stroke P ending in Typst's hooked foot), with a t crossbar also going left, the stroke coloured orange, teal or a mix, no circle | "4 but the t stroke also goes to left and the color has either pp or t or a mix somehow, the circle is very weird" | T3 2026-12-09 | open |
| S69 | Icon: round 3 variant 3 (two-tone P and t stroke), variant 4 on a dark tile where a tile is needed | "y go" (to: pick 3, 4 where a tile is needed) | T3 2026-12-09 | built (assets/icon) |
| S70 | The model designs freely; no fixed vocabulary of looks | "well the point is the model can design freely..." | T3 2026-12-09 | open |
| S71 | The model may get tools for designing | "we just might need to give it some tools or whatever necessary" | T3 2026-12-09 | open |
| S72 | Build a framework around generation: agents, tools and whatever is needed | "and obviously einen rahmen schaffen using agents and the tools and whatever" | T3 2026-12-09 | open |
| S73 | Where the model views its result depends on the client, VS Code or browser | "well that depends on if we are working in vs code or in browser" | T3 2026-12-09 | open |
| S74 | Ship an engine for viewing results, since only HTML and CSS are needed | "also can we ship a engine maybe? i mean we only need html + css right?" | T3 2026-12-09 | open |
| S75 | The Claude Code extension in VS Code as a source too | "claude code extension in vs code work too?" | T3 2026-12-09 | open |
| S76 | Generation through Copilot in VS Code worked earlier | "i think it worked earlier in vs code with copilot" | T3 2026-12-09 | open |
| S77 | Claude Code is installed beside Copilot, Copilot is what he uses | "claude code is installed but i used copilot" | T3 2026-12-09 | open |
| S78 | Claude Code stays a source he switches to sometimes | "but sometimes i might wanna use claude code" | T3 2026-12-09 | open |
| S79 | His wiki is a self-hosted Confluence server (Data Center) | "server from the company" | T3 2026-12-09 | open |
| S80 | Confluence output both uploads directly and produces an import file | "both" (to: upload with a token, or a file to import by hand) | T3 2026-12-09 | open |
| S83 | Anyone can use and deploy powerprompt; no personal setup in the product | "this project should be useable and deployable by anyone" | T3 2026-12-09 | open |
| S84 | The test presentation must be far more diverse: topics, ideas, animations | "how diverse is the presentation you are testing it on? can we add more topics more ideas more animations and more?" | T3 2026-12-09 | open |
| S85 | This kind of testing is core to the product | "this kinda testing is core to what we do" | T3 2026-12-09 | open |
| S86 | The tests and their results are stored for later | "also how do we store it for later?" | T3 2026-12-09 | open (S87: release attachments) |
| S87 | Run screenshots and generated scenes go into GitHub release attachments | "attachment." | T3 2026-12-09 | open |
| S88 | Benchmark ideas and references come from a wide search for good, diverse presentations with strong animation, not invented ones | "search a lot with neuland to find many diverse things and also GOOD presentations with cool animations so you don't have to slop around yourself" | T3 2026-12-09 | open |
| S89 | Cover as much as possible with own ideas too, without making testing too expensive | "but also do stuff yourself so we cover as much as possible without making testing too expensive" | T3 2026-12-09 | open |
| S90 | Complex tests too, not only single scenes | "and also do complex tests too!" | T3 2026-12-09 | open |
| S91 | Study the complex code-rendered "I'm Upping My P(doom)" music videos and aim for that kind of ambition | "i want you to look at that one im upping my p doom and try to do stuff like that too"; "the complex one theres a few" | T3 2026-12-09 | open |
| S92 | Decisions: time besides clicks yes, sync to speech later, one element across scenes by label yes, words as shapes yes, `#talk` / `#chapter` / labels yes | "1 yes · 2 later · 3 yes · 4 yes · 5 yes" | T3 2026-12-09 | open |
| S93 | Parser defaults: a word change that cuts text off redesigns that scene, which should be rare; moving, deleting and the real minus stay as proposed | "a redesign, rare / b ok / c ok / d ok" | T3 2026-12-09 | open |
| S94 | Decide when the whole talk, one scene, or only the words change, and consider giving the model the diff to turn into a diff of the relevant HTML | "when do we redesign the entire thing, when do we redesign only a scene? And when is it okay to just exchange the text? ... just giving the model the diff. And then letting it translate that into a diff of the relevant HTML section" | T3 2026-12-09 | open |
| S95 | KISS on the surface, everything still possible and easy to find; place things by how often they are needed and how much they matter | "KISS on the surface, but you can still do EVERYTHING you might wanna do, and still don't make it hard to find stuff (like Word or that shit)"; "when do we need what. how often do we need what. whats how important to the user." | T3 2026-12-10 | open |
| S96 | Web client: direction F (stage across the preview, step thumbnails and neighbouring scenes under it, one menu plus Ctrl+K) | "y" (to: F recommended) | T3 2026-12-10 | open |
| S97 | Decide how the preview reloads and when regeneration starts, asked before | "we should consider how we do reloading, i asked this before" | T3 2026-12-10 | decide |
| S98 | See what an action costs (a regenerate), and what a state, a scene or a diff costs | "where do we see what costs what, e.g. a regenerate etc. and how much costs only a state or aonly a scene or whatever or by diff" | T3 2026-12-10 | open |
| S99 | Reload automatically a moment after typing stops, with a spend limit | "yes ok" (to: automatic with a spend limit, recommended) | T3 2026-12-10 | open |
| S100 | A model per action: patches on a cheap model, the final generation on the best one | "a user also might wanna use a different model for different actions. e.g. for the diff he's ok with sonnet or haiku but the whole thing like for the final generation should be done with opus" | T3 2026-12-10 | open |

## N: needs

| id | job story | from |
|----|-----------|------|
| N1 | When I build a talk, I want to write the exact words and say how each part should look and move, so I get what I mean instead of the AI's average. | S2 S9 S17 S18 S24 S26 S33 S45 S51 |
| N2 | When I only change words, I want the result updated at once without a model, so I neither wait nor spend tokens. | S10 S18 S46 S47 |
| N3 | When I change how something looks, I want only that part regenerated, by a model I pick (cheap on its own, expensive on a click), and a clean full regenerate for the final version, so I decide cost and quality. | S10 S19 S20 S47 |
| N4 | When I write the source, I want a clean language with literal text and instructions clearly apart, no repetition, highlighting and a formatter, so the source reads well and tools can check it. | S23 S25 S27 S28 S29 S32 S34 S35 S40 S43 |
| N5 | When I edit, I want the source on the left and the live result on the right, in VS Code over Remote SSH and on the web, so I see every change where I work. | S3 S21 S38 S54 S55 |
| N6 | When I generate, I want to use the LLM access I already have (the Copilot seat in VS Code, subscriptions, API keys, a proxy) and rerun the same source on several models, so I pay nothing extra and can compare. | S1 S16 S37 |
| N7 | When a talk is done, I want static versions (PDF, PowerPoint, Confluence) that show each animation state as a reel with its explanation, and a documentation version with a subset in another language, so the talk lives on as documentation. | S4 S5 S14 S15 |
| N8 | When a result is good, I want it kept, and when the tool did not do what I wrote, I want to see that, so I never lose work or trust a wrong result. | S45 S48 S51 S53 |
| N9 | When I start another talk, I want general rules, visual directions and my project's rules reused in their tiers, so each talk starts from what was learned. | S11 S12 S13 S52 |
| N10 | When a talk needs it, I want continuous morphs instead of fixed slides and fixed slide types, so any presentation is possible. | S41 S50 |

## R: requirements

"The system" is powerprompt in each of its clients (VS Code extension, web app) unless one is named.

| id | requirement | verified by | need | data source | state |
|----|-------------|-------------|------|-------------|-------|
| R1 | The source language shall be valid Typst that the current Typst release parses with zero errors. | Each example parsed by the pinned current `typst-syntax` in CI | N4 | Typst release | open |
| R2 | The source language shall mark on-screen text and look instructions with different syntax forms, so that no token can be read as both. | Grammar test: each example's AST splits into text nodes and instruction nodes with no overlap | N1 N4 | parser | open (S58: text in `[...]`) |
| R3 | The source language shall let each text entry carry an optional look instruction. | Grammar test | N1 N4 | parser | built (syntax) |
| R4 | The source language shall need each instruction once per element, never once per state. | Grammar test on a multi-state example | N4 | parser | open |
| R4a | The source language shall give each state of an element one form that typstyle at 100 columns keeps on one line when the state's text and look fit in 100 characters. | typstyle round trip on the showcase | N4 | typstyle | open (S62: form B) |
| R5 | The system shall format the source with typstyle at 100 columns and highlight it through the Typst grammar. | Formatter round trip on each example is stable | N4 | typstyle, Tinymist | open |
| R6 | When the user changes only on-screen text, the system shall update the result within 300 ms without calling a model. | E2E: edit text, measure update, assert zero model calls | N2 | parser; how text reaches the result is open (P1) | open |
| R7 | When the user changes one look instruction, the system shall call a model only for the part of the result that instruction affects. | E2E: change one instruction, assert the rest of the result is byte-identical and the model input covers only that part | N3 | unit of generation is open (P3) | open |
| R8 | The system shall let the user set the model per run and per scope (element, scene, chapter, all). | E2E in each client | N3 N6 | model list of the source | open |
| R9 | When the user starts a final export, the system shall generate the whole result from the source with no earlier result as input. | Unit: export request carries no earlier result | N3 | none | open |
| R10 | The system shall offer only models that the selected LLM source reports as available. | E2E with a source mock that lists 2 models | N6 | source's model list | open |
| R11 | The VS Code extension shall generate through the Copilot models VS Code offers (`vscode.lm`) with no CLI installed. | E2E in VS Code over Remote SSH with no `copilot` or `claude` on PATH | N6 | vscode.lm | open |
| R12 | The system shall accept further LLM sources through one source interface: an API key, a subscription through Claude Code or T3 Code, and an OpenAI-compatible endpoint such as CLIProxyAPI. | Contract test per source against its recorded responses | N6 | per source | open |
| R13 | The system shall run the same source on 2 or more models and show their results side by side. | E2E | N6 | runs store | open |
| R14 | While the user edits a source file, the system shall show the result beside it and follow the edited scene. | E2E in VS Code and web | N5 | parser | open |
| R15 | The VS Code extension shall work identically in a local window and in a Remote SSH window. | CI E2E runs the extension in both modes | N5 | none | open |
| R16 | The web app shall build to static files (index.html plus assets, Nix output `packages.<system>.web`) that run under any host name and base path, and reach models only through relative `/v1` URLs of an OpenAI-compatible endpoint the host serves, so anyone deploys it behind their own endpoint without a key in the browser. | E2E against a recorded OpenAI-compatible endpoint, served under two host names and a sub path | N5 N6 | the deployer's endpoint | open |
| R16a | The repository shall document one way to deploy the web app: a static server plus a `/v1` forward to an OpenAI-compatible endpoint that adds the key. | A fresh deploy from the docs passes the web E2E suite | N5 | none | open |
| R17 | The system shall keep each generated result of each part and let the user restore any earlier one. | E2E: generate twice, restore first, compare | N8 | version store | open |
| R18 | When a result lacks a text or look instruction from the source, the system shall mark that element in the preview. | Check per instruction against the result, failing on a known-bad output | N8 | result, parsed source | open |
| R19 | When a result clips or cuts off text at any of the sizes the source targets, the system shall mark it. | Layout check at 3 viewport sizes | N8 | rendered result | open |
| R20 | The system shall render scenes as continuous states and also as separate pages, chosen by the source. | E2E on an example with both | N10 | AST | open |
| R21 | The source language shall have no fixed scene types. | Grammar review: no layout enum | N10 | none | open |
| R22 | The system shall export to PDF, PowerPoint and Confluence, each animated part as a reel of its states, each state with its explanation. | Export of the showcase opened in each target | N7 | renderer | open |
| R23 | The system shall export a documentation version from a selection of scenes in a language the user picks. | E2E | N7 | AST | open |
| R24 | The system shall load rules from three tiers (general, project, scene) and visual directions, and show which rules fed a generation. | Unit + E2E | N9 | rules files | open |
| R25 | The system shall name its parts with words a presenter knows ("output", not "adapter"; no "deck"), each user-visible term listed in a glossary test. | Glossary check on UI strings | N1 | UI strings | open |
| R26 | When the user presses next, the system shall advance one state within 100 ms. | E2E keyboard and click | N10 | runtime | built (player, E2E in Chromium) |
| R27 | Each release shall pass the E2E suite in VS Code Remote and in the web app before it is published. | CI gate | N8 | CI | open |
| R28 | The system shall carry one icon (assets/icon: icon.svg, icon-tile.svg, icon-mono.svg), a mix of PowerPoint's and Typst's, legible at 16 px in the VS Code activity bar and as the web favicon. | Render at 16, 24, 48, 128 px on light and dark | N9 | design/icon | open |
| R29 | The source language shall carry every look instruction in one free-text `look` attribute, available on the file, each scene, each state and each span. | Grammar review: no other look attribute in the prelude | N1 N4 | parser | open |
| R30 | The system shall give each scene one step per `#state` it holds, and advance through them without a model. | Unit: step count equals `#state` count on each example; E2E stepping with the model source cut off | N10 | AST | built (player) |
| R31 | The system shall generate through its own agent harness: the rule tiers and visual directions as instructions, a set of tools (render and view each state, measure the real words, run the result checks, vetted libraries), and a bound on iterations per part. | Harness test with a scripted model: tools called, checks run, loop stops at the bound | N1 N8 N9 | tools, checks | open |
| R32 | The harness shall run unchanged on each LLM source, through the source's tool calling (`vscode.lm` tools in VS Code, OpenAI-compatible tool calls). | Same harness test on both source adapters | N6 | tool-calling API of each source | open |
| R33 | Where the Claude Code extension (`anthropic.claude-code`) is installed, the VS Code extension shall offer it as a source, running its bundled `resources/native-binary/claude` headless with the user's sign-in from that extension and giving it the harness tools over MCP. | E2E with the extension installed in the test VS Code and a recorded session | N6 | Claude Code extension | open |
| R34 | The system shall offer a prompt-file source that writes the assembled request to a file the user runs in any chat (S16 "here in chat"), and reads the answer back from a file. | E2E: write, paste a recorded answer, result renders | N6 | none | open |
| R35 | The general rule tier shall carry the first repo's tested findings: descender padding on gradient text, no `background-clip: text` on a parent of transformed children, per-letter geometry for emphatic looks, the anti-slop guardrails. | Each finding has a check that fails on the first chat's faulty output | N8 N9 | first repo's SKILL.md | open |
| R36 | When the user publishes to Confluence from VS Code, the extension shall create or update the page on Confluence (Data Center or Cloud) through its REST API with the user's personal access token, in storage format, each reel picture uploaded as an attachment. | E2E against a Confluence Data Center test instance and a Cloud test site | N7 | Confluence REST API | open |
| R37 | The system shall also write the Confluence output as a file the user imports by hand. | Import of the file into the test instance shows the same page | N7 | none | decide (file format, see note) |
| R38 | The repository shall hold a benchmark collection (`bench/`) of 30 or more scenes covering every pair of values across topic, content kind, animation kind, language, text amount and look specificity, each with its derived checks and known-bad and known-good results, its ideas taken from a collection of real excellent presentations (`bench/references.md`, S88). | Coverage script reports no uncovered pair; each check fails its known-bad and passes its known-good result | N8 | bench/ | open |
| R39 | Each change to generation shall run against the whole benchmark, storing per run a score summary in git and the screenshots and generated scenes as GitHub release attachments (S87), with a report page per run. | CI job produces both; a deliberately worse prompt lowers the summary score | N8 | bench/, run store | open |
| R40 | The system shall store the user's pick per benchmark scene and use the picks to calibrate the beauty judge. | Judge agreement with stored picks reported per run | N8 | picks | open |
| R41 | The benchmark shall run in two tiers: a smoke tier (8 to 10 scenes covering every value of every dimension, one run, a cheap model) on each change, and the full tier (every pair, 3 runs, the judge panel) before each release; a scene whose source, prompt and model are unchanged is not generated again. | Coverage script per tier; a rerun with nothing changed makes zero model calls | N8 | bench/, run cache | open |
| R42 | The benchmark shall hold a complex tier of complete talks (10 to 20 scenes, file and group looks, cross-scene morphs, a continuous stretch, conflicting looks between levels), each with an ordered edit script whose every step states what must stay untouched; the run fails when an edit regenerates or changes anything it lists. | Edit scripts replayed per release; a deliberately over-eager regenerate fails them | N3 N8 | bench/talks | open |
| R43 | The source language shall let a `#state` advance by itself after a duration (`after:`) and hold timed sub-steps, and the player shall run them on its clock without a model (S92, P10). | Unit on the parser; E2E: a timed state advances within 50 ms of its duration with the network cut off | N10 | AST, player clock | built (parser `after:`, player); timed sub-steps open |
| R44 | The source language shall mark one element across scenes or states by a shared label `<name>`, and the player shall carry that element over between them (S92, P12). | Bench talks' carried elements morph across scenes; parser reports one id per label | N10 | AST | built (parser, player) |
| R45 | The player shall allow words drawn as geometry (paths, points, cells) while it alone holds the exact words, and the checks shall read the words back from the drawing (S92, P13). | Check fails a drawing that misspells a word and passes the exact one | N1 N8 | player, checks | built (player: `pp.geometry`, drawing check) |
| R46 | The source language shall carry file settings in `#talk(look:, lang:)` and groups of scenes in `#chapter(look:)[...]` (S92). | Parser tests on bench/talks | N4 N9 | AST | built (parser) |
| R47 | The source language shall later accept per-word times from a rehearsal recording aligned to the notes (S92, P11: later). | Deferred | N10 | rehearsal recording | candidate |
| R48 | When only words change, the system shall swap them without a model and then run the cut-off check; a scene that fails it is redesigned (S93). | E2E: a longer translation that overflows triggers exactly one scene's redesign; a fitting one triggers none | N2 N8 | parser diff, checks | open |

## Long-term drop ranking

How likely each requirement is to be dropped over the product's whole life, most likely first.

| rank | requirement | reason |
|------|-------------|--------|
| 1 | R13 same source on several models side by side | Useful while models are compared; once one model is trusted for a look, runs go to that model and the comparison view sits unused |
| 2 | R12 sources beyond Copilot, Claude Code and an OpenAI-compatible endpoint | An OpenAI-compatible proxy (e.g. CLIProxyAPI) already fronts subscriptions and API keys, so dedicated adapters for each repeat it |
| 3 | R22 PowerPoint part of the static export | PowerPoint cannot hold the morphs; PDF and Confluence cover sharing and documentation |
| 4 | R24 showing which rules fed a generation | The tiers stay; the trace is a debugging aid that matters less once rules settle |
| 5 | R20 both continuous states and separate pages | Continuous morphs may cover pages as a special case, making the switch redundant |
| 6 | R4a one-line state form | Depends on the form chosen for S58 |
| 7 | R17 version history per scene | Stays while generation is non-deterministic, i.e. for as long as a model renders |
| 8 | R23 documentation version | Living documentation is a stated goal (S4) |
| 9 | R16 web app | A stated goal (S54) |
| 10 | R18 R19 marking ignored instructions and clipped text | Each answers a fault seen in the first chat (S39 S45 S51) |
| 11 | R1 to R11, R14, R15, R21, R25 to R30 | Core: the language, updating words without a model, regenerating only what changed, Copilot through VS Code, split preview, Remote, release gate, icon |

## P: open pipeline questions

None of these is decided. The first session built one answer to each without asking (S67); that answer is listed as
one candidate among others, never as the default. Each is decided from research and a prototype that measures it.

| id | question | candidates | decides | state |
|----|----------|------------|---------|-------|
| P1 | What does the model receive? | the source file as written; one part of it; a parsed structure (text replaced by ids, looks kept); only a diff against the last run plus the earlier result; a brief compiled from the source plus the rule tiers | cost per edit (R6 R7), how far the model can rewrite words (S2) | open |
| P2 | What does the model return? | finished HTML/CSS/JS (first session); code against one animation library; Typst that Typst itself compiles; rejected: a description within a fixed vocabulary that a runtime plays (S70) | whether stepping works without a model (R30), whether static reels come for free (R22), how R18 checks the result | open |
| P3 | What is the unit of generation? | the whole file; a scene; a state; an element | what an edit regenerates (R7), what is kept as a version (R17) | open |
| P4 | How do the user's words reach the result? | the model never sees them and the result holds slots the tool fills (first session); the model sees and must copy them; the runtime lays out text itself | S2 "you own the visuals", R6 | open |
| P5 | Who runs the presentation? | a runtime we write, fixed across talks; the generated result carries its own; an existing engine | R26 R30, S49 | open |
| P6 | What size and shape is the result? | 16:9 pages (first session); any aspect the source asks for; a continuous canvas | R19 R20, S50 | open |
| P7 | How do rule tiers and visual directions reach the model? | prepended prompt text (first session); retrieved per part; compiled into P1's brief | R24, cost per call | open |
| P8 | How much of the harness (R31, S72) runs per change: one shot, or the agent loop with tools? | one shot; an agent that renders and looks at its states, gets the real words' sizes, runs the checks (clipping, ignored looks) itself and iterates; vetted libraries (animation, path morphing, icons) | quality against cost and time per change (R6 R7) | open |
| P9 | Where does "render and view each state" run, per client (S73, S74)? | the preview rasterises itself through SVG foreignObject (modern-screenshot, html-to-image), in both clients, nothing installed, being measured against headless screenshots; a shipped engine for a CSS subset (satori with resvg, Blitz), which narrows what the model may write; a headless browser on the extension host's machine or on the web host | whether the model sees pictures in each client (R31), and what it may write (S70) | open |
| P10 | Is there a time axis besides clicks? | states advance only on click (today); a state may advance by itself after a duration; sub-steps inside a state on a timeline | whether talks can run unattended and whether motion timing is checkable (S91) | decided: yes (S92), R43 |
| P11 | Can words sync to speech? | no; per-word times from a recorded rehearsal aligned to the notes, as the music videos align their vocals | karaoke-style reveals tied to the speaker (S91) | decided: later (S92), R47 |
| P12 | Can an element carry over between scenes? | only through look prose; an element marked as the same across scenes, which the player hands over | morphs across scenes, continuous camera moves (S50, S91) | decided: yes, by label (S92), R44 |
| P13 | May words be drawn as geometry (paths, points, cells) instead of page text? | no, every word sits in its own page element (P4 today); yes, with the player still owning the exact words and the checks reading them from the geometry | type effects like the music videos (S91), R18 checks | decided: yes (S92), R45 |
| P14 | For a change that needs a model, how much is regenerated (S94)? | patch: the model gets the source diff and the scene's current code and returns an edit of that code; scene redesign; whole-talk redesign; patch first and escalate to redesign when the result fails its checks | cost per change, keeping good results (S48), consistency across scenes | open |
| P15 | When does a change that needs a model start (S10, S19, S46, S97)? | automatically a moment after typing stops, cancelled and restarted on a further edit; only on an Update click; patches automatically and redesigns on click; a budget cap on automatic spend | wasted spend on half-typed looks, waiting, S46 | decided: automatic after typing stops, cancelled on a further edit, under a spend limit; on click once the limit is reached (S99) |
| P16 | Where does cost show (S98)? | as an estimate where an action is chosen (Regenerate dropdown, Update); per version in Versions; a spend view one step from the menu; never as a permanent panel | trust in automatic runs, model choice | open |
