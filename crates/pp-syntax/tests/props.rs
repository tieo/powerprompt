//! Property tests: random valid sources and random edits, checking the id rules after each edit and that the
//! diff classifies the edit.
//!
//! A generated source is a list of scenes; the generator keeps its own model, renders it to Typst, edits the
//! model, renders again, and parses both (the second with the first as `prev`). It knows which elements are the
//! same before and after, so the id rules are checked against that knowledge, never against the parser's output.

use pp_syntax::{diff, parse, Document, Kind, Status};
use proptest::prelude::*;
use proptest::sample::Index;

#[derive(Clone, Debug, PartialEq)]
enum Inner {
    Span { look: Option<String>, words: String },
    Text(String),
}

#[derive(Clone, Debug, PartialEq)]
enum Body {
    Empty,
    Words(String),
    // Holds at least one span; texts never sit next to each other.
    Inner(Vec<Inner>),
}

#[derive(Clone, Debug, PartialEq)]
enum Item {
    State { look: Option<String>, body: Body },
    Span { look: Option<String>, words: String },
    Text(String),
    Code { lang: String, text: String },
    Notes(String),
}

#[derive(Clone, Debug, PartialEq)]
struct Scene {
    look: Option<String>,
    // Texts never sit next to each other: the parser joins them into one run.
    items: Vec<Item>,
}

const WORDS: &[&str] = &[
    "Größe",
    "für",
    "Übermaß",
    "alpha",
    "beta",
    "gamma",
    "100",
    "%",
    "→",
    "·",
    "*fett*",
    "_kursiv_",
    "\"Zitat\"",
    "-19%",
    "+20%",
    "it's",
    "\\",
    "--",
    "x",
    "METR",
    "2025",
    "a.b",
    ":",
    "naïve",
    "日本",
];
const LOOKS: &[&str] = &[
    "giant green",
    "muted",
    "appears on click",
    "sharp 8-pointed amber star",
    "left half, slides in",
    "crooked \"hand drawn\" rule",
    "größer und rot",
    "",
];
const CODE: &[&str] = &["let", "x", "=", "$HOME", "#", "{", "}", "`a`", "fn()", "#scene[x]", "$((1+2))", "// c"];

fn words() -> impl Strategy<Value = String> {
    prop::collection::vec(prop::sample::select(WORDS), 1..6).prop_filter_map("needs a word", |mut v| {
        // A trailing `\` would escape the closing bracket.
        while v.last() == Some(&"\\") {
            v.pop();
        }
        if v.iter().all(|w| *w == "\\") {
            return None;
        }
        Some(v.join(" "))
    })
}

fn look() -> impl Strategy<Value = Option<String>> {
    prop::option::of((prop::sample::select(LOOKS), 0u8..20).prop_map(|(l, n)| format!("{l} {n}")))
}

fn code() -> impl Strategy<Value = Item> {
    (
        prop::sample::select(&["sh", "ts", "py"][..]),
        prop::collection::vec(prop::collection::vec(prop::sample::select(CODE), 1..5), 1..4),
    )
        .prop_map(|(lang, lines)| Item::Code {
            lang: lang.to_string(),
            text: lines.iter().map(|l| l.join(" ")).collect::<Vec<_>>().join("\n"),
        })
}

fn inner_body() -> impl Strategy<Value = Body> {
    prop::collection::vec((prop::option::of(words()), look(), words()), 1..3).prop_flat_map(|spans| {
        prop::option::of(words()).prop_map(move |tail| {
            let mut v = vec![];
            for (text, look, words) in spans.clone() {
                if let Some(t) = text {
                    v.push(Inner::Text(t));
                }
                v.push(Inner::Span { look, words });
            }
            if let Some(t) = tail {
                v.push(Inner::Text(t));
            }
            Body::Inner(v)
        })
    })
}

/// An item that is not loose text, so it can go anywhere.
fn element() -> impl Strategy<Value = Item> {
    prop_oneof![
        3 => (look(), prop_oneof![1 => Just(Body::Empty), 4 => words().prop_map(Body::Words), 2 => inner_body()])
            .prop_map(|(look, body)| Item::State { look, body }),
        3 => (look(), words()).prop_map(|(look, words)| Item::Span { look, words }),
        1 => code(),
        1 => words().prop_map(Item::Notes),
    ]
}

fn scene() -> impl Strategy<Value = Scene> {
    (look(), prop::collection::vec((prop::option::of(words()), element()), 0..5), prop::option::of(words())).prop_map(
        |(look, parts, tail)| {
            let mut items = vec![];
            for (text, el) in parts {
                if let Some(t) = text {
                    items.push(Item::Text(t));
                }
                items.push(el);
            }
            if let Some(t) = tail {
                items.push(Item::Text(t));
            }
            Scene { look, items }
        },
    )
}

fn render_look(l: &Option<String>) -> String {
    match l {
        Some(l) => format!("(look: \"{}\")", l.replace('\\', "\\\\").replace('"', "\\\"")),
        None => String::new(),
    }
}

fn render_item(i: &Item) -> String {
    match i {
        Item::Text(t) => t.clone(),
        Item::Span { look, words } => format!("#span{}[{words}]", render_look(look)),
        Item::Notes(w) => format!("#notes[{w}]"),
        Item::Code { lang, text } => format!("```{lang}\n{text}\n```"),
        Item::State { look, body } => {
            let args = if look.is_none() { "()".to_string() } else { render_look(look) };
            match body {
                Body::Empty => format!("#state{args}"),
                Body::Words(w) => format!("#state{args}[{w}]"),
                Body::Inner(v) => {
                    let parts: Vec<_> = v
                        .iter()
                        .map(|i| match i {
                            Inner::Text(t) => t.clone(),
                            Inner::Span { look, words } => format!("#span{}[{words}]", render_look(look)),
                        })
                        .collect();
                    format!("#state{args}[\n    {}\n  ]", parts.join("\n    "))
                }
            }
        }
    }
}

fn render_scene(s: &Scene) -> String {
    let body: Vec<_> = s.items.iter().map(render_item).collect();
    format!("#scene{}[\n  {}\n]", render_look(&s.look), body.join("\n  "))
}

fn render(scenes: &[Scene]) -> String {
    let mut out = String::from("#import \"prelude.typ\": *\n\n");
    for s in scenes {
        out.push_str(&render_scene(s));
        out.push_str("\n\n");
    }
    out
}

/// Whether a scene's only content is loose text, which the parser keeps as the scene's own words.
fn words_only(s: &Scene) -> bool {
    matches!(s.items.as_slice(), [Item::Text(_)])
}

fn item_kinds(i: &Item, out: &mut Vec<Kind>) {
    match i {
        Item::Text(_) => out.push(Kind::Text),
        Item::Span { .. } => out.push(Kind::Span),
        Item::Notes(_) => out.push(Kind::Notes),
        Item::Code { .. } => out.push(Kind::Code),
        Item::State { body, .. } => {
            out.push(Kind::State);
            if let Body::Inner(v) = body {
                for i in v {
                    out.push(match i {
                        Inner::Text(_) => Kind::Text,
                        Inner::Span { .. } => Kind::Span,
                    });
                }
            }
        }
    }
}

/// The element kinds the parser must produce for a scene, in source order.
fn kinds(s: &Scene) -> Vec<Kind> {
    let mut out = vec![];
    if !words_only(s) {
        for i in &s.items {
            item_kinds(i, &mut out);
        }
    }
    out
}

/// Number of elements the first `n` items produce.
fn elements_before(s: &Scene, n: usize) -> usize {
    if words_only(s) {
        return 0;
    }
    let mut out = vec![];
    for i in &s.items[..n] {
        item_kinds(i, &mut out);
    }
    out.len()
}

/// A place in the generated model that holds words: (scene, item, inner).
fn word_units(scenes: &[Scene]) -> Vec<(usize, usize, Option<usize>)> {
    let mut out = vec![];
    for (si, s) in scenes.iter().enumerate() {
        for (ii, i) in s.items.iter().enumerate() {
            match i {
                Item::State { body: Body::Inner(v), .. } => {
                    out.extend((0..v.len()).map(|k| (si, ii, Some(k))));
                }
                Item::State { body: Body::Empty, .. } => {}
                _ => out.push((si, ii, None)),
            }
        }
    }
    out
}

/// A place that holds a look: (scene, item, inner); item None is the scene itself.
fn look_units(scenes: &[Scene]) -> Vec<(usize, Option<usize>, Option<usize>)> {
    let mut out = vec![];
    for (si, s) in scenes.iter().enumerate() {
        out.push((si, None, None));
        for (ii, i) in s.items.iter().enumerate() {
            match i {
                Item::Span { .. } => out.push((si, Some(ii), None)),
                Item::State { body, .. } => {
                    out.push((si, Some(ii), None));
                    if let Body::Inner(v) = body {
                        for (k, x) in v.iter().enumerate() {
                            if matches!(x, Inner::Span { .. }) {
                                out.push((si, Some(ii), Some(k)));
                            }
                        }
                    }
                }
                _ => {}
            }
        }
    }
    out
}

/// Pre-order index of item `ii` (and its inner child `k`) within the scene's elements.
fn element_index(s: &Scene, ii: usize, k: Option<usize>) -> usize {
    elements_before(s, ii) + k.map_or(0, |k| k + 1)
}

#[derive(Clone, Debug)]
enum Edit {
    Word(Index, String),
    Look(Index, Option<String>),
    InsertElement(Index, Index, Item),
    RemoveElement(Index, Index),
    InsertScene(Index, Scene),
    RemoveScene(Index),
}

fn edit() -> impl Strategy<Value = Edit> {
    prop_oneof![
        (any::<Index>(), words()).prop_map(|(i, w)| Edit::Word(i, w)),
        (any::<Index>(), look()).prop_map(|(i, l)| Edit::Look(i, l)),
        (any::<Index>(), any::<Index>(), element()).prop_map(|(a, b, e)| Edit::InsertElement(a, b, e)),
        (any::<Index>(), any::<Index>()).prop_map(|(a, b)| Edit::RemoveElement(a, b)),
        (any::<Index>(), scene()).prop_map(|(i, s)| Edit::InsertScene(i, s)),
        any::<Index>().prop_map(Edit::RemoveScene),
    ]
}

/// What the edit did, in the generated model's terms, so the checks know what to expect.
#[derive(Debug)]
enum Applied {
    // Owner: the scene, and the element index in it, or None when the words or look are the scene's own.
    Word { scene: usize, element: Option<usize> },
    Look { scene: usize, element: Option<usize> },
    // Scene and the index of the first element the change touches.
    Element { scene: usize, first: usize },
    InsertScene(usize),
    RemoveScene(usize),
}

fn set_words(scenes: &mut [Scene], (si, ii, k): (usize, usize, Option<usize>), w: String) -> bool {
    let item = &mut scenes[si].items[ii];
    let slot = match (item, k) {
        (Item::State { body: Body::Inner(v), .. }, Some(k)) => match &mut v[k] {
            Inner::Text(t) => t,
            Inner::Span { words, .. } => words,
        },
        (Item::State { body: Body::Words(t), .. }, None) => t,
        (Item::Span { words, .. }, None) => words,
        (Item::Text(t), None) => t,
        (Item::Notes(t), None) => t,
        (Item::Code { text, .. }, None) => {
            // Code takes code-like words: keep them free of markup the fence would not care about anyway.
            let new = w.replace('\\', "/");
            if *text == new {
                return false;
            }
            *text = new;
            return true;
        }
        _ => unreachable!(),
    };
    if *slot == w {
        return false;
    }
    *slot = w;
    true
}

fn set_look(scenes: &mut [Scene], (si, ii, k): (usize, Option<usize>, Option<usize>), l: Option<String>) -> bool {
    let slot = match ii {
        None => &mut scenes[si].look,
        Some(ii) => match (&mut scenes[si].items[ii], k) {
            (Item::Span { look, .. }, None) => look,
            (Item::State { look, .. }, None) => look,
            (Item::State { body: Body::Inner(v), .. }, Some(k)) => match &mut v[k] {
                Inner::Span { look, .. } => look,
                Inner::Text(_) => unreachable!(),
            },
            _ => unreachable!(),
        },
    };
    if *slot == l {
        return false;
    }
    *slot = l;
    true
}

fn apply(scenes: &mut Vec<Scene>, e: Edit) -> Option<Applied> {
    match e {
        Edit::Word(i, w) => {
            let units = word_units(scenes);
            if units.is_empty() {
                return None;
            }
            let u = units[i.index(units.len())];
            if !set_words(scenes, u, w) {
                return None;
            }
            let s = &scenes[u.0];
            let element = if words_only(s) { None } else { Some(element_index(s, u.1, u.2)) };
            Some(Applied::Word { scene: u.0, element })
        }
        Edit::Look(i, l) => {
            let units = look_units(scenes);
            let u = units[i.index(units.len())];
            if !set_look(scenes, u, l) {
                return None;
            }
            let element = u.1.map(|ii| element_index(&scenes[u.0], ii, u.2));
            Some(Applied::Look { scene: u.0, element })
        }
        Edit::InsertElement(si, at, item) => {
            if scenes.is_empty() {
                return None;
            }
            let si = si.index(scenes.len());
            let s = &mut scenes[si];
            let at = at.index(s.items.len() + 1);
            let first = elements_before(s, at);
            s.items.insert(at, item);
            Some(Applied::Element { scene: si, first })
        }
        Edit::RemoveElement(si, at) => {
            if scenes.is_empty() {
                return None;
            }
            let si = si.index(scenes.len());
            let s = &mut scenes[si];
            let candidates: Vec<usize> = (0..s.items.len())
                .filter(|&k| {
                    !matches!(s.items[k], Item::Text(_))
                        && !(k > 0
                            && k + 1 < s.items.len()
                            && matches!(s.items[k - 1], Item::Text(_))
                            && matches!(s.items[k + 1], Item::Text(_)))
                })
                .collect();
            if candidates.is_empty() {
                return None;
            }
            let k = candidates[at.index(candidates.len())];
            let first = elements_before(s, k);
            s.items.remove(k);
            Some(Applied::Element { scene: si, first })
        }
        Edit::InsertScene(at, sc) => {
            let at = at.index(scenes.len() + 1);
            scenes.insert(at, sc);
            Some(Applied::InsertScene(at))
        }
        Edit::RemoveScene(at) => {
            if scenes.is_empty() {
                return None;
            }
            let at = at.index(scenes.len());
            scenes.remove(at);
            Some(Applied::RemoveScene(at))
        }
    }
}

fn distinct(scenes: &[Scene]) -> bool {
    let r: Vec<_> = scenes.iter().map(render_scene).collect();
    let mut s = r.clone();
    s.sort();
    s.dedup();
    s.len() == r.len()
}

fn check_shape(doc: &Document, scenes: &[Scene], src: &str) -> Result<(), TestCaseError> {
    prop_assert!(doc.diagnostics.is_empty(), "diagnostics {:#?}\n{src}", doc.diagnostics);
    prop_assert_eq!(doc.scenes.len(), scenes.len());
    for (d, g) in doc.scenes.iter().zip(scenes) {
        let got: Vec<Kind> = d.elements.iter().map(|e| e.kind).collect();
        prop_assert_eq!(got, kinds(g), "{}", src);
        let states = g.items.iter().filter(|i| matches!(i, Item::State { .. })).count();
        prop_assert_eq!(d.states as usize, states);
    }
    Ok(())
}

fn element_ids(doc: &Document, s: usize) -> Vec<&str> {
    doc.scenes[s].elements.iter().map(|e| e.id.as_str()).collect()
}

/// Scenes of `old` and `new` that are the same scene, by index, given the edit.
fn scene_pairs(applied: &Applied, n_old: usize) -> Vec<(usize, usize)> {
    match applied {
        Applied::InsertScene(at) => (0..n_old).map(|i| (i, if i < *at { i } else { i + 1 })).collect(),
        Applied::RemoveScene(at) => {
            (0..n_old).filter(|i| i != at).map(|i| (i, if i < *at { i } else { i - 1 })).collect()
        }
        _ => (0..n_old).map(|i| (i, i)).collect(),
    }
}

proptest! {
    #![proptest_config(ProptestConfig { cases: 1000, ..ProptestConfig::default() })]

    #[test]
    fn random_sources_parse_to_the_generated_shape(scenes in prop::collection::vec(scene(), 0..6)) {
        let src = render(&scenes);
        let doc = parse(&src, None);
        check_shape(&doc, &scenes, &src)?;
        let ids: Vec<_> = doc.scenes.iter().map(|s| s.id.clone()).collect();
        prop_assert_eq!(ids, (1..=scenes.len()).map(|i| format!("s{i}")).collect::<Vec<_>>());
    }

    #[test]
    fn edits_keep_ids_and_diff_classifies_them(
        scenes in prop::collection::vec(scene(), 1..6),
        e in edit(),
    ) {
        prop_assume!(distinct(&scenes));
        let mut edited = scenes.clone();
        let applied = apply(&mut edited, e);
        prop_assume!(applied.is_some());
        let applied = applied.unwrap();
        prop_assume!(distinct(&edited));

        let (a, b) = (render(&scenes), render(&edited));
        let old = parse(&a, None);
        let new = parse(&b, Some(&old));
        check_shape(&old, &scenes, &a)?;
        check_shape(&new, &edited, &b)?;

        // Scene ids: every scene the edit did not add or remove keeps its id.
        for (i, j) in scene_pairs(&applied, scenes.len()) {
            prop_assert_eq!(&old.scenes[i].id, &new.scenes[j].id, "scene {} -> {}\n{}\n---\n{}", i, j, a, b);
        }
        // Element ids.
        match &applied {
            Applied::Word { .. } | Applied::Look { .. } | Applied::InsertScene(_) | Applied::RemoveScene(_) => {
                for (i, j) in scene_pairs(&applied, scenes.len()) {
                    prop_assert_eq!(element_ids(&old, i), element_ids(&new, j));
                }
            }
            Applied::Element { scene, first } => {
                for i in 0..scenes.len() {
                    let (o, n) = (element_ids(&old, i), element_ids(&new, i));
                    if i != *scene {
                        prop_assert_eq!(o, n);
                    } else if !words_only(&scenes[i]) && !words_only(&edited[i]) {
                        prop_assert_eq!(&o[..*first], &n[..*first], "elements before the edit\n{}\n---\n{}", a, b);
                    }
                }
            }
        }

        // The diff names exactly what the edit changed.
        let d = diff(&old, &new);
        let ctx = format!("{applied:?}\n{d:#?}\n{a}\n---\n{b}");
        match &applied {
            Applied::Word { scene, element } => {
                prop_assert!(!d.needs_model, "{}", ctx);
                prop_assert_eq!(d.scenes.len(), 1, "{}", ctx);
                let sc = &d.scenes[0];
                prop_assert_eq!(&sc.id, &old.scenes[*scene].id);
                prop_assert!(!sc.look && !sc.structure, "{}", ctx);
                match element {
                    None => prop_assert!(sc.words && sc.elements.is_empty(), "{}", ctx),
                    Some(k) => {
                        prop_assert!(!sc.words, "{}", ctx);
                        prop_assert_eq!(sc.elements.len(), 1, "{}", ctx);
                        let ec = &sc.elements[0];
                        prop_assert_eq!(&ec.id, &old.scenes[*scene].elements[*k].id);
                        prop_assert!(ec.words && !ec.look && !ec.structure, "{}", ctx);
                    }
                }
            }
            Applied::Look { scene, element } => {
                prop_assert!(d.needs_model, "{}", ctx);
                prop_assert_eq!(d.scenes.len(), 1, "{}", ctx);
                let sc = &d.scenes[0];
                prop_assert!(!sc.words && !sc.structure, "{}", ctx);
                match element {
                    None => prop_assert!(sc.look && sc.elements.is_empty(), "{}", ctx),
                    Some(k) => {
                        prop_assert!(!sc.look, "{}", ctx);
                        prop_assert_eq!(sc.elements.len(), 1, "{}", ctx);
                        let ec = &sc.elements[0];
                        prop_assert_eq!(&ec.id, &old.scenes[*scene].elements[*k].id);
                        prop_assert!(ec.look && !ec.words && !ec.structure, "{}", ctx);
                    }
                }
            }
            Applied::Element { scene, .. } => {
                prop_assert!(d.needs_model, "{}", ctx);
                prop_assert_eq!(d.scenes.len(), 1, "{}", ctx);
                prop_assert_eq!(&d.scenes[0].id, &old.scenes[*scene].id);
                prop_assert_eq!(d.scenes[0].status, Status::Changed);
                prop_assert!(d.scenes[0].structure, "{}", ctx);
            }
            Applied::InsertScene(at) => {
                prop_assert!(d.needs_model, "{}", ctx);
                prop_assert_eq!(d.scenes.len(), 1, "{}", ctx);
                prop_assert_eq!(d.scenes[0].status, Status::Added);
                prop_assert_eq!(&d.scenes[0].id, &new.scenes[*at].id);
            }
            Applied::RemoveScene(at) => {
                prop_assert!(!d.needs_model, "{}", ctx);
                prop_assert_eq!(d.scenes.len(), 1, "{}", ctx);
                prop_assert_eq!(d.scenes[0].status, Status::Removed);
                prop_assert_eq!(&d.scenes[0].id, &old.scenes[*at].id);
            }
        }
    }

    /// The parser never panics, whatever the input.
    #[test]
    fn arbitrary_text_never_panics(src in "(#scene|#state|#span|#notes|\\[|\\]|\\(|\\)|look: |\"|\\\\|`|\\$|<l>|[a-zäöü ]|\n){0,60}") {
        let doc = parse(&src, None);
        let again = parse(&src, Some(&doc));
        let _ = diff(&doc, &again);
    }
}
