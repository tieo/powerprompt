//! Unit tests written from the requirements: R1 to R4, R29, R30, the id rules and the diff classes.

use pp_syntax::{diff, parse, Diagnostic, Document, Element, Inline, Kind, Severity};

const SHOWCASE: &str = include_str!("../../../examples/showcase.typ");

fn errors(doc: &Document) -> Vec<&Diagnostic> {
    doc.diagnostics.iter().filter(|d| d.severity == Severity::Error).collect()
}

fn el<'a>(doc: &'a Document, id: &str) -> &'a Element {
    doc.scenes.iter().flat_map(|s| s.elements.iter()).find(|e| e.id == id).unwrap_or_else(|| panic!("no element {id}"))
}

fn plain(e: &Element) -> &str {
    &e.words.as_ref().expect("element has words").plain
}

#[test]
fn showcase_parses_without_diagnostics() {
    let doc = parse(SHOWCASE, None);
    assert!(doc.diagnostics.is_empty(), "{:#?}", doc.diagnostics);
    assert_eq!(doc.scenes.len(), 3);
    let ids: Vec<_> = doc.scenes.iter().map(|s| s.id.as_str()).collect();
    assert_eq!(ids, ["s1", "s2", "s3"]);
}

#[test]
fn showcase_scene_one_has_four_steps_with_looks() {
    let doc = parse(SHOWCASE, None);
    let s = &doc.scenes[0];
    assert_eq!(s.look.as_deref(), Some("left a morphing SVG, right headline and subtitle"));
    assert_eq!(s.states, 4, "R30: one step per #state");
    let states: Vec<_> = s.elements.iter().filter(|e| e.kind == Kind::State).collect();
    assert_eq!(states.len(), 4);
    assert_eq!(states[0].id, "s1/st1");
    assert_eq!(states[0].state, Some(1));
    assert_eq!(states[0].look.as_deref(), Some("smooth gray circle"));
    assert_eq!(states[3].state, Some(4));
}

#[test]
fn showcase_heading_with_linebreak_is_one_unit() {
    let doc = parse(SHOWCASE, None);
    let st1 = el(&doc, "s1/st1");
    assert_eq!(plain(st1), "Durchschnitt\nOhne Vorgaben");
    let inline = &st1.words.as_ref().unwrap().inline;
    assert_eq!(inline.len(), 1, "{inline:?}");
    match &inline[0] {
        Inline::Heading { level, c } => {
            assert_eq!(*level, 1);
            assert_eq!(
                c,
                &vec![
                    Inline::Text { v: "Durchschnitt".into() },
                    Inline::Br,
                    Inline::Text { v: "Ohne Vorgaben".into() },
                ]
            );
        }
        other => panic!("expected heading, got {other:?}"),
    }
    assert_eq!(plain(el(&doc, "s1/st2")), "Exakt\n100 % sicher");
    assert_eq!(plain(el(&doc, "s1/st3")), "Exakt falsch\nGeraten & vorgegeben");
}

#[test]
fn showcase_spans_inside_a_state_belong_to_it() {
    let doc = parse(SHOWCASE, None);
    let st4 = el(&doc, "s1/st4");
    assert!(st4.words.is_none(), "a state holding spans has no words of its own");
    let sp1 = el(&doc, "s1/sp1");
    assert_eq!(sp1.parent.as_deref(), Some("s1/st4"));
    assert_eq!(sp1.state, Some(4));
    assert_eq!(sp1.look.as_deref(), Some("amber rule"));
    assert_eq!(plain(sp1), "100 % sicher → exakt");
    assert_eq!(plain(el(&doc, "s1/sp2")), "Unsicher → fragen · Websuche");
    let n = el(&doc, "s1/n1");
    assert_eq!(n.kind, Kind::Notes);
    assert_eq!(n.parent, None);
    assert_eq!(plain(n), "Ohne Vorgaben zieht KI immer zum Durchschnitt.");
}

#[test]
fn showcase_minus_before_digit_is_kept_as_a_symbol() {
    let doc = parse(SHOWCASE, None);
    let s = &doc.scenes[1];
    assert_eq!(s.states, 0);
    let spans: Vec<_> = s.elements.iter().collect();
    assert_eq!(spans.len(), 4, "loose spaces between spans make no text element");
    assert!(spans.iter().all(|e| e.kind == Kind::Span && e.state.is_none()));
    assert_eq!(plain(el(&doc, "s2/sp1")), "+20%");
    let minus = el(&doc, "s2/sp3");
    assert_eq!(plain(minus), "\u{2212}19%");
    assert_eq!(
        minus.words.as_ref().unwrap().inline,
        vec![Inline::Sym { src: "-".into(), v: "\u{2212}".into() }, Inline::Text { v: "19%".into() }]
    );
    assert_eq!(plain(el(&doc, "s2/sp4")), "measured slower · METR 2025");
}

#[test]
fn showcase_code_block_is_its_own_element() {
    let doc = parse(SHOWCASE, None);
    let c = el(&doc, "s3/c1");
    assert_eq!(c.kind, Kind::Code);
    assert_eq!(c.lang.as_deref(), Some("ts"));
    assert_eq!(
        plain(c),
        "export function hashVisuals(ast: VisualAST, model: string) {\n  return sha256(`${ast}::${model}`)\n}"
    );
    let sp = el(&doc, "s3/sp1");
    assert_eq!(sp.look.as_deref(), Some("green badge, appears on click"));
    assert_eq!(plain(sp), "0 tokens");
}

#[test]
fn ranges_are_one_based_lines_and_utf16_columns() {
    let doc = parse(SHOWCASE, None);
    let st1 = el(&doc, "s1/st1");
    assert_eq!((st1.range.line, st1.range.col), (4, 4), "the call starts after `#`");
    assert_eq!(doc.scenes[0].range.line, 3);
    assert_eq!(doc.scenes[2].range.end_line, 26);
}

#[test]
fn empty_file() {
    let doc = parse("", None);
    assert!(doc.scenes.is_empty());
    assert!(doc.diagnostics.is_empty());
    assert_eq!(doc.look, None);
}

#[test]
fn nested_spans() {
    let doc = parse(r#"#scene[#span(look: "a")[x #span(look: "b")[y] z]]"#, None);
    assert!(doc.diagnostics.is_empty(), "{:#?}", doc.diagnostics);
    let s = &doc.scenes[0];
    let got: Vec<_> = s
        .elements
        .iter()
        .map(|e| (e.id.as_str(), e.kind, e.parent.as_deref(), e.words.as_ref().map(|w| w.plain.as_str())))
        .collect();
    assert_eq!(
        got,
        vec![
            ("s1/sp1", Kind::Span, None, None),
            ("s1/t1", Kind::Text, Some("s1/sp1"), Some("x")),
            ("s1/sp2", Kind::Span, Some("s1/sp1"), Some("y")),
            ("s1/t2", Kind::Text, Some("s1/sp1"), Some("z")),
        ]
    );
}

#[test]
fn code_block_keeps_hash_and_dollar() {
    let src = "#scene[\n  ```sh\n  echo $HOME # not a call\n  x=$((1+2)) #scene[ ]\n  ```\n]\n";
    let doc = parse(src, None);
    assert!(doc.diagnostics.is_empty(), "{:#?}", doc.diagnostics);
    let c = el(&doc, "s1/c1");
    assert_eq!(c.lang.as_deref(), Some("sh"));
    assert_eq!(plain(c), "echo $HOME # not a call\nx=$((1+2)) #scene[ ]");
    assert_eq!(doc.scenes[0].elements.len(), 1);
}

#[test]
fn inline_code_and_math_stay_in_the_words() {
    let doc = parse(r#"#scene[Run `ls` and $x^2$ now]"#, None);
    let s = &doc.scenes[0];
    assert!(s.elements.is_empty(), "inline code is no element");
    let w = s.words.as_ref().unwrap();
    assert_eq!(w.plain, "Run ls and x^2 now");
    assert!(w.inline.contains(&Inline::Code { v: "ls".into(), lang: None }));
    assert!(w.inline.contains(&Inline::Math { v: "x^2".into(), block: false }));
}

#[test]
fn german_umlauts_and_columns() {
    let src = "#scene[Größe für Übermaß]\n#scene[äöü #foo[x]]";
    let doc = parse(src, None);
    assert_eq!(doc.scenes[0].words.as_ref().unwrap().plain, "Größe für Übermaß");
    let d = errors(&doc);
    assert_eq!(d.len(), 1, "{d:#?}");
    assert_eq!(d[0].code, "unknown-function");
    // `#foo` starts after `#scene[äöü #`: 11 UTF-16 units before `foo`.
    assert_eq!((d[0].range.line, d[0].range.col), (2, 13));
}

#[test]
fn columns_count_utf16_units() {
    let src = "#scene[😀 #foo[x]]";
    let doc = parse(src, None);
    let d = errors(&doc);
    assert_eq!(d[0].range.col, 12, "the emoji is two UTF-16 units");
}

#[test]
fn very_long_words() {
    let word = "Donaudampfschifffahrtsgesellschaftskapitän".repeat(500);
    let src = format!("#scene[#span(look: \"long\")[{word} {word}]]");
    let doc = parse(&src, None);
    assert!(doc.diagnostics.is_empty());
    assert_eq!(plain(el(&doc, "s1/sp1")), format!("{word} {word}"));
}

#[test]
fn smart_quotes_strong_emph() {
    let doc = parse(r#"#scene[Er sagte "*ja*" und _nein_'s]"#, None);
    let w = doc.scenes[0].words.as_ref().unwrap();
    assert_eq!(w.plain, "Er sagte \"ja\" und nein's");
    assert_eq!(
        w.inline,
        vec![
            Inline::Text { v: "Er sagte ".into() },
            Inline::Quote { double: true },
            Inline::Strong { c: vec![Inline::Text { v: "ja".into() }] },
            Inline::Quote { double: true },
            Inline::Text { v: " und ".into() },
            Inline::Emph { c: vec![Inline::Text { v: "nein".into() }] },
            Inline::Quote { double: false },
            Inline::Text { v: "s".into() },
        ]
    );
}

#[test]
fn escapes_and_shorthands() {
    let doc = parse(r#"#scene[a \# b -- c ... d~e]"#, None);
    let w = doc.scenes[0].words.as_ref().unwrap();
    assert_eq!(w.plain, "a # b \u{2013} c \u{2026} d\u{a0}e");
}

#[test]
fn spaces_collapse_and_trim_like_typst() {
    let doc = parse("#scene[\n   one\n   two   \\   three\n\n  four  ]", None);
    let w = doc.scenes[0].words.as_ref().unwrap();
    assert_eq!(w.plain, "one two\nthree\n\nfour");
}

#[test]
fn loose_text_between_elements_becomes_text_elements() {
    let doc = parse(r#"#scene[Intro #span[mid] outro #state[s]]"#, None);
    let kinds: Vec<_> = doc.scenes[0].elements.iter().map(|e| (e.id.as_str(), e.kind)).collect();
    assert_eq!(
        kinds,
        vec![("s1/t1", Kind::Text), ("s1/sp1", Kind::Span), ("s1/t2", Kind::Text), ("s1/st1", Kind::State)]
    );
    assert!(doc.scenes[0].words.is_none());
    assert_eq!(plain(el(&doc, "s1/t2")), "outro");
}

#[test]
fn state_without_body_is_a_step_without_words() {
    let doc = parse(r#"#scene[#state(look: "circle grows") #state(look: "circle shrinks")[]]"#, None);
    assert!(doc.diagnostics.is_empty(), "{:#?}", doc.diagnostics);
    assert_eq!(doc.scenes[0].states, 2);
    assert!(doc.scenes[0].elements.iter().all(|e| e.words.is_none()));
}

#[test]
fn file_level_look_and_lang() {
    let doc = parse("#talk(look: \"dark, calm\", lang: \"de\")\n#scene[x]", None);
    assert!(doc.diagnostics.is_empty(), "{:#?}", doc.diagnostics);
    assert_eq!(doc.look.as_deref(), Some("dark, calm"));
    assert_eq!(doc.lang.as_deref(), Some("de"));
}

#[test]
fn import_of_the_prelude_is_fine() {
    let doc = parse("#import \"pre2.typ\": *\n#scene[x]", None);
    assert!(doc.diagnostics.is_empty(), "{:#?}", doc.diagnostics);
}

// Diagnostics.

#[test]
fn typst_syntax_error_has_position() {
    let doc = parse("#scene(look: \"x\")[\n  #span(look: \"y\"[z]\n]", None);
    let d = errors(&doc);
    assert!(!d.is_empty());
    assert!(d.iter().all(|d| d.code == "syntax"), "{d:#?}");
    assert_eq!(d[0].range.line, 2, "{d:#?}");
}

#[test]
fn unterminated_string_is_a_syntax_error() {
    let doc = parse("#scene(look: \"x)[y]", None);
    assert!(errors(&doc).iter().any(|d| d.code == "syntax" && d.range.line == 1));
}

#[test]
fn unknown_function() {
    let doc = parse("#scene[\n  #box[x]\n]", None);
    let d = errors(&doc);
    assert_eq!(d.len(), 1);
    assert_eq!(d[0].code, "unknown-function");
    assert!(d[0].message.contains("box"), "{}", d[0].message);
    assert_eq!((d[0].range.line, d[0].range.col), (2, 4));
}

#[test]
fn unknown_function_at_top_level() {
    let doc = parse("#slide[x]", None);
    assert_eq!(errors(&doc)[0].code, "unknown-function");
}

#[test]
fn look_not_a_string() {
    for (src, line, col) in [
        ("#scene[#span(look: 5)[x]]", 1, 20),
        ("#scene(look: none)[x]", 1, 14),
        ("#scene[\n#state(look: [red])[x]]", 2, 14),
        ("#talk(look: (a: 1))", 1, 13),
    ] {
        let doc = parse(src, None);
        let d = errors(&doc);
        assert_eq!(d.len(), 1, "{src}: {d:#?}");
        assert_eq!(d[0].code, "look-not-string", "{src}");
        assert_eq!((d[0].range.line, d[0].range.col), (line, col), "{src}");
    }
}

#[test]
fn reveal_like_look_without_state_is_not_an_error() {
    let doc = parse(r#"#scene[#span(look: "appears on click, then fades in")[x]]"#, None);
    assert!(doc.diagnostics.is_empty(), "{:#?}", doc.diagnostics);
    assert_eq!(doc.scenes[0].states, 0);
}

#[test]
fn unknown_argument() {
    let doc = parse(r#"#scene(style: "x")[y]"#, None);
    assert_eq!(errors(&doc)[0].code, "unknown-argument");
}

#[test]
fn state_outside_scene_body_is_misplaced() {
    let doc = parse("#state[x]\n#scene[#span[#state[y]]]", None);
    let codes: Vec<_> = errors(&doc).iter().map(|d| d.code.as_str()).collect();
    assert_eq!(codes, ["misplaced", "misplaced"]);
}

#[test]
fn text_outside_a_scene_is_reported() {
    let doc = parse("stray words\n#scene[x]", None);
    assert_eq!(doc.diagnostics.len(), 1);
    assert_eq!(doc.diagnostics[0].severity, Severity::Warning);
    assert_eq!(doc.diagnostics[0].code, "outside-scene");
}

// Ids.

#[test]
fn scene_label_names_the_scene() {
    let doc = parse("#scene[a] <intro>\n#scene[b]", None);
    assert!(doc.diagnostics.is_empty(), "{:#?}", doc.diagnostics);
    assert_eq!(doc.scenes[0].id, "intro");
    assert_eq!(doc.scenes[0].label.as_deref(), Some("intro"));
    assert_eq!(doc.scenes[1].id, "s2");
}

#[test]
fn reserved_and_duplicate_labels() {
    let doc = parse("#scene[a] <s7>\n#scene[b] <x>\n#scene[c] <x>", None);
    let codes: Vec<_> = errors(&doc).iter().map(|d| d.code.as_str()).collect();
    assert_eq!(codes, ["label", "label"]);
    let ids: Vec<_> = doc.scenes.iter().map(|s| s.id.as_str()).collect();
    assert_eq!(ids, ["s1", "x", "s3"]);
}

fn ids(doc: &Document) -> Vec<String> {
    doc.scenes
        .iter()
        .flat_map(|s| std::iter::once(s.id.clone()).chain(s.elements.iter().map(|e| e.id.clone())))
        .collect()
}

#[test]
fn word_edit_keeps_ids_and_needs_no_model() {
    let old = parse(SHOWCASE, None);
    let new = parse(&SHOWCASE.replace("Websuche", "Web-Suche jetzt"), Some(&old));
    assert_eq!(ids(&old), ids(&new));
    let d = diff(&old, &new);
    assert!(!d.needs_model);
    assert_eq!(d.scenes.len(), 1);
    assert_eq!(d.scenes[0].id, "s1");
    assert_eq!(d.scenes[0].elements.len(), 1);
    let e = &d.scenes[0].elements[0];
    assert_eq!(e.id, "s1/sp2");
    assert!(e.words && !e.look && !e.structure);
}

#[test]
fn look_edit_keeps_ids_and_needs_a_model() {
    let old = parse(SHOWCASE, None);
    let new = parse(&SHOWCASE.replace("giant red", "giant crimson"), Some(&old));
    assert_eq!(ids(&old), ids(&new));
    let d = diff(&old, &new);
    assert!(d.needs_model);
    assert_eq!(d.scenes.len(), 1);
    let e = &d.scenes[0].elements;
    assert_eq!(e.len(), 1);
    assert_eq!(e[0].id, "s2/sp3");
    assert!(e[0].look && !e[0].words && !e[0].structure);
}

#[test]
fn scene_look_edit() {
    let old = parse(SHOWCASE, None);
    let new = parse(&SHOWCASE.replace("line 2 highlighted", "line 3 highlighted"), Some(&old));
    let d = diff(&old, &new);
    assert!(d.needs_model);
    assert_eq!(d.scenes.len(), 1);
    assert!(d.scenes[0].look && !d.scenes[0].structure && !d.scenes[0].words);
    assert!(d.scenes[0].elements.is_empty());
}

#[test]
fn inserting_a_scene_keeps_every_other_scene_id() {
    let old = parse(SHOWCASE, None);
    let src = SHOWCASE.replacen("#scene(", "#scene[new first]\n\n#scene(", 1);
    let new = parse(&src, Some(&old));
    let new_ids: Vec<_> = new.scenes.iter().map(|s| s.id.as_str()).collect();
    assert_eq!(new_ids, ["s4", "s1", "s2", "s3"]);
    assert_eq!(new.next_scene, 5);
    let d = diff(&old, &new);
    assert!(d.needs_model);
    assert_eq!(d.scenes.len(), 1);
    assert_eq!(d.scenes[0].id, "s4");
    assert_eq!(d.scenes[0].status, pp_syntax::Status::Added);
}

#[test]
fn removing_a_scene_keeps_every_other_scene_id_and_never_reuses_it() {
    let old = parse(SHOWCASE, None);
    let start = SHOWCASE.find("#scene(look: \"asym").unwrap();
    let end = SHOWCASE.find("#scene(look: \"code").unwrap();
    let src = format!("{}{}", &SHOWCASE[..start], &SHOWCASE[end..]);
    let new = parse(&src, Some(&old));
    let new_ids: Vec<_> = new.scenes.iter().map(|s| s.id.as_str()).collect();
    assert_eq!(new_ids, ["s1", "s3"]);
    let d = diff(&old, &new);
    assert!(!d.needs_model, "dropping a scene needs no generation");
    assert_eq!(d.scenes.len(), 1);
    assert_eq!(d.scenes[0].status, pp_syntax::Status::Removed);
    // A scene added afterwards gets a fresh id, never the removed one.
    let again = parse(&format!("{src}\n#scene[later]"), Some(&new));
    assert_eq!(again.scenes.last().unwrap().id, "s4");
}

#[test]
fn inserting_an_element_changes_only_later_ids_of_its_scene() {
    let old = parse(SHOWCASE, None);
    let src = SHOWCASE
        .replace("  #span(look: \"giant red\")", "  #span(look: \"new\")[inserted]\n  #span(look: \"giant red\")");
    let new = parse(&src, Some(&old));
    let s2_old: Vec<_> = old.scenes[1].elements.iter().map(|e| e.id.clone()).collect();
    let s2_new: Vec<_> = new.scenes[1].elements.iter().map(|e| e.id.clone()).collect();
    assert_eq!(s2_old[..2], s2_new[..2]);
    assert_eq!(s2_new.len(), 5);
    assert_eq!(ids(&old)[..1], ids(&new)[..1]);
    for i in [0, 2] {
        assert_eq!(
            old.scenes[i].elements.iter().map(|e| &e.id).collect::<Vec<_>>(),
            new.scenes[i].elements.iter().map(|e| &e.id).collect::<Vec<_>>()
        );
    }
    let d = diff(&old, &new);
    assert!(d.needs_model);
    assert_eq!(d.scenes.len(), 1);
    assert_eq!(d.scenes[0].id, "s2");
    assert!(d.scenes[0].structure);
}

#[test]
fn without_prev_ids_are_positional() {
    let a = parse("#scene[a]\n#scene[b]", None);
    assert_eq!(a.scenes[1].id, "s2");
    assert_eq!(a.next_scene, 3);
}

#[test]
fn prev_round_trips_through_json() {
    let old = parse(SHOWCASE, None);
    let json = serde_json::to_string(&old).unwrap();
    let back: Document = serde_json::from_str(&json).unwrap();
    assert_eq!(back, old);
}

#[test]
fn json_shape() {
    let doc = parse("#scene(look: \"big\")[#state(look: \"red\")[*Hi*]]", None);
    let v = serde_json::to_value(&doc).unwrap();
    let st = &v["scenes"][0]["elements"][0];
    assert_eq!(st["id"], "s1/st1");
    assert_eq!(st["kind"], "state");
    assert_eq!(st["parent"], serde_json::Value::Null);
    assert_eq!(st["state"], 1);
    assert_eq!(st["words"]["plain"], "Hi");
    assert_eq!(st["words"]["inline"][0]["t"], "strong");
    assert_eq!(st["words"]["inline"][0]["c"][0]["v"], "Hi");
    assert_eq!(st["range"]["line"], 1);
    assert!(st["range"]["endCol"].is_number());
    assert_eq!(v["nextScene"], 2);
}

#[test]
fn parse_time_500_scenes() {
    let body = SHOWCASE.split_once('\n').unwrap().1;
    let mut src = String::new();
    while src.matches("#scene").count() < 500 {
        src.push_str(body);
    }
    let n = src.matches("#scene").count();
    let t = std::time::Instant::now();
    let doc = parse(&src, None);
    let cold = t.elapsed();
    let edited = src.replacen("Websuche", "Suche", 1);
    let t = std::time::Instant::now();
    let doc2 = parse(&edited, Some(&doc));
    let warm = t.elapsed();
    let t = std::time::Instant::now();
    let d = diff(&doc, &doc2);
    let dt = t.elapsed();
    assert_eq!(doc.scenes.len(), n);
    assert!(!d.needs_model);
    eprintln!("parse-time: {n} scenes, {} bytes: cold {cold:?}, with prev {warm:?}, diff {dt:?}", src.len());
    assert!(cold.as_millis() < 1000 && warm.as_millis() < 1000);
}

// Talk, chapters, element labels, tables.

#[test]
fn chapters_group_scenes() {
    let src = "#chapter(look: \"warm\")[\n  #scene[a] <one>\n  #scene[b]\n]\n#scene[c]";
    let doc = parse(src, None);
    assert!(doc.diagnostics.is_empty(), "{:#?}", doc.diagnostics);
    assert_eq!(doc.chapters.len(), 1);
    assert_eq!(doc.chapters[0].id, "ch1");
    assert_eq!(doc.chapters[0].look.as_deref(), Some("warm"));
    let got: Vec<_> = doc.scenes.iter().map(|s| (s.id.as_str(), s.chapter.as_deref())).collect();
    assert_eq!(got, [("one", Some("ch1")), ("s2", Some("ch1")), ("s3", None)]);
}

#[test]
fn chapter_inside_a_chapter_is_misplaced() {
    let doc = parse("#chapter[#chapter[#scene[x]]]", None);
    assert_eq!(errors(&doc)[0].code, "misplaced");
}

#[test]
fn element_label_is_its_id_and_carries_across_scenes() {
    let src = "#scene[#span(look: \"ruler\")[now] <ruler> rest] <a>\n#scene[#span[x] #span[later] <ruler>] <b>";
    let doc = parse(src, None);
    assert!(doc.diagnostics.is_empty(), "{:#?}", doc.diagnostics);
    let a: Vec<_> = doc.scenes[0].elements.iter().map(|e| e.id.as_str()).collect();
    assert_eq!(a, ["ruler", "a/t1"]);
    let b: Vec<_> = doc.scenes[1].elements.iter().map(|e| e.id.as_str()).collect();
    assert_eq!(b, ["b/sp1", "ruler"], "a labeled element takes no number");
    assert_eq!(doc.scenes[1].elements[1].label.as_deref(), Some("ruler"));
    assert_eq!(doc.carried.len(), 1);
    assert_eq!(doc.carried[0].id, "ruler");
    assert_eq!(doc.carried[0].scenes, ["a", "b"]);
}

#[test]
fn a_label_repeats_across_states_of_one_scene() {
    let doc = parse("#scene[#state[#span[0] <n>] #state[#span[1] <n>] #state[#span[2] <n>]]", None);
    assert!(doc.diagnostics.is_empty(), "{:#?}", doc.diagnostics);
    let got: Vec<_> =
        doc.scenes[0].elements.iter().filter(|e| e.kind == Kind::Span).map(|e| (e.id.as_str(), e.state)).collect();
    assert_eq!(got, [("n", Some(1)), ("n", Some(2)), ("n", Some(3))]);
    assert!(doc.carried.is_empty(), "one scene carries nothing across scenes");
    let edited = parse("#scene[#state[#span[0] <n>] #state[#span[one] <n>] #state[#span[2] <n>]]", Some(&doc));
    let d = diff(&doc, &edited);
    assert!(!d.needs_model);
    assert_eq!(d.scenes[0].elements.len(), 1);
}

#[test]
fn a_label_once_in_every_step_and_once_in_a_state_clash() {
    let doc = parse("#scene[#span[a] <n> #state[#span[b] <n>]]", None);
    assert_eq!(errors(&doc)[0].code, "label");
}

#[test]
fn labeled_parent_keeps_its_label_in_children() {
    let doc = parse("#scene[#state[#span[x] <inner>] <first>]", None);
    assert!(doc.diagnostics.is_empty(), "{:#?}", doc.diagnostics);
    assert_eq!(el(&doc, "inner").parent.as_deref(), Some("first"));
    assert_eq!(el(&doc, "first").state, Some(1));
}

#[test]
fn element_label_errors() {
    for src in ["#scene[#span[x] <a> #span[y] <a>]", "#scene[#span[x] <sp1>]", "#scene[#span[x] <a>] <a>"] {
        let doc = parse(src, None);
        let codes: Vec<_> = errors(&doc).iter().map(|d| d.code.as_str()).collect();
        assert_eq!(codes, ["label"], "{src}");
    }
}

#[test]
fn label_after_words_is_reported() {
    let doc = parse("#scene[just words <x>]", None);
    assert_eq!(doc.diagnostics.len(), 1);
    assert_eq!(doc.diagnostics[0].code, "label");
    assert_eq!(doc.diagnostics[0].severity, Severity::Warning);
}

#[test]
fn table_cells_are_words_units() {
    let src = "#scene[#table(columns: 2, [Größe], [*1,5* m], [], [-3])]";
    let doc = parse(src, None);
    assert!(doc.diagnostics.is_empty(), "{:#?}", doc.diagnostics);
    let t = el(&doc, "s1/tb1");
    assert_eq!(t.kind, Kind::Table);
    assert_eq!(t.columns, Some(2));
    let cells: Vec<_> = doc.scenes[0]
        .elements
        .iter()
        .filter(|e| e.kind == Kind::Cell)
        .map(|e| (e.id.as_str(), e.parent.as_deref(), e.words.as_ref().map(|w| w.plain.as_str())))
        .collect();
    assert_eq!(
        cells,
        [
            ("s1/cl1", Some("s1/tb1"), Some("Größe")),
            ("s1/cl2", Some("s1/tb1"), Some("1,5 m")),
            ("s1/cl3", Some("s1/tb1"), None),
            ("s1/cl4", Some("s1/tb1"), Some("\u{2212}3")),
        ]
    );
}

#[test]
fn table_columns_must_be_a_number() {
    let doc = parse("#scene[#table(columns: \"2\", [a])]", None);
    assert_eq!(errors(&doc)[0].code, "not-a-number");
}

#[test]
fn chapter_look_edit_regenerates_its_scenes_only() {
    let src = "#chapter(look: \"warm\")[#scene[a] <a> #scene[b] <b>]\n#chapter(look: \"cold\")[#scene[c] <c>]";
    let old = parse(src, None);
    let new = parse(&src.replace("warm", "hot"), Some(&old));
    let d = diff(&old, &new);
    assert_eq!(d.regenerate, ["a", "b"]);
    assert!(d.scenes.iter().all(|s| s.context && !s.look));
}

#[test]
fn moving_a_scene_into_another_chapter_regenerates_it() {
    let a = "#chapter(look: \"warm\")[#scene[a] <a> #scene[b] <b>]\n#chapter(look: \"cold\")[#scene[c] <c>]";
    let b = "#chapter(look: \"warm\")[#scene[b] <b>]\n#chapter(look: \"cold\")[#scene[c] <c> #scene[a] <a>]";
    let old = parse(a, None);
    let d = diff(&old, &parse(b, Some(&old)));
    assert_eq!(d.regenerate, ["a"]);
}

#[test]
fn language_change_needs_no_model() {
    let old = parse("#talk(lang: \"en\")\n#scene[Hello]", None);
    let d = diff(&old, &parse("#talk(lang: \"de\")\n#scene[Hallo]", Some(&old)));
    assert!(d.file.lang);
    assert!(!d.needs_model, "{d:#?}");
}

#[test]
fn file_look_edit_regenerates_every_scene() {
    let old = parse("#talk(look: \"ink\")\n#scene[a]\n#scene[b]", None);
    let d = diff(&old, &parse("#talk(look: \"neon\")\n#scene[a]\n#scene[b]", Some(&old)));
    assert_eq!(d.regenerate, ["s1", "s2"]);
}

// R43: a state advances by itself after `after:`, a duration in quotes, in seconds or milliseconds.

#[test]
fn state_after_reads_seconds_and_milliseconds() {
    let doc = parse("#scene[#state(after: \"2s\")[a] #state(after: \"1.5s\")[b] #state(after: \"500ms\")[c] #state[d]]", None);
    assert!(errors(&doc).is_empty(), "{:?}", doc.diagnostics);
    let after: Vec<_> = doc.scenes[0].elements.iter().filter(|e| e.kind == Kind::State).map(|e| e.after).collect();
    assert_eq!(after, [Some(2000.0), Some(1500.0), Some(500.0), None]);
}

#[test]
fn state_after_refuses_anything_but_a_duration() {
    for bad in ["2", "\"2\"", "\"soon\"", "\"-1s\"", "\"2 min\"", "\"1e3ms\"", "\"infs\"", "\"1.2.3s\"", "2s"] {
        let doc = parse(&format!("#scene[#state(after: {bad})[a]]"), None);
        let codes: Vec<_> = errors(&doc).iter().map(|d| d.code.as_str()).collect();
        assert!(
            codes.contains(&"not-a-duration") || codes.contains(&"syntax"),
            "after: {bad} gave {codes:?}"
        );
        assert_eq!(doc.scenes[0].elements.iter().find(|e| e.kind == Kind::State).and_then(|e| e.after), None);
    }
}

#[test]
fn after_is_only_for_states() {
    let doc = parse("#scene[#span(after: \"2s\")[a]]", None);
    assert_eq!(errors(&doc)[0].code, "unknown-argument");
    let doc = parse("#scene(after: \"2s\")[a]", None);
    assert_eq!(errors(&doc)[0].code, "unknown-argument");
}

#[test]
fn changing_after_needs_no_model_and_keeps_ids() {
    let old = parse("#scene[#state(after: \"2s\")[a] #state[b]]", None);
    let new = parse("#scene[#state(after: \"3s\")[a] #state(after: \"1s\")[b]]", Some(&old));
    let d = diff(&old, &new);
    assert!(!d.needs_model, "{d:#?}");
    let changed: Vec<_> = d.scenes[0].elements.iter().filter(|e| e.after).map(|e| e.id.as_str()).collect();
    assert_eq!(changed, ["s1/st1", "s1/st2"]);
    let ids = |d: &Document| d.scenes[0].elements.iter().map(|e| e.id.clone()).collect::<Vec<_>>();
    assert_eq!(ids(&old), ids(&new));
}

#[test]
fn after_round_trips_through_json() {
    let doc = parse("#scene[#state(after: \"250ms\")[a]]", None);
    let back: Document = serde_json::from_str(&serde_json::to_string(&doc).unwrap()).unwrap();
    assert_eq!(back, doc);
    assert!(serde_json::to_string(&parse("#scene[#state[a]]", None)).unwrap().find("\"after\"").is_none());
}
