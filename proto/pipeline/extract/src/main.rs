//! Reads a powerprompt Typst source and prints two JSON documents side by side:
//! `structure` (ids, kinds, looks, line and letter counts; what a model may see)
//! and `words` (id -> lines; what only the player inserts). Ids come from the
//! position of an element in the tree, never from its words, so a text edit
//! keeps every id and every look, and a stored generation stays valid.
//!
//! Words are taken per `[...]` content node: every leaf of the node is joined
//! in source order (`-` in `-19%` and `\` are separate leaves), so the words
//! equal the source text with only the markup syntax removed.
use serde_json::{json, Map, Value};
use typst_syntax::{parse, SyntaxKind, SyntaxNode};

struct Scene {
    look: Option<String>,
    states: Vec<Option<String>>,
    elements: Vec<Value>,
    words: Map<String, Value>,
    notes: Vec<String>,
}

fn callee(n: &SyntaxNode) -> String {
    n.children().next().map(|c| c.full_text().to_string()).unwrap_or_default()
}

fn str_value(n: &SyntaxNode) -> String {
    let t = n.full_text().to_string();
    let inner = &t[1..t.len() - 1];
    inner.replace("\\\"", "\"").replace("\\\\", "\\")
}

/// The `look:` string and the trailing `[...]` body of a call.
fn args(n: &SyntaxNode) -> (Option<String>, Option<SyntaxNode>) {
    let mut look = None;
    let mut body = None;
    for a in n.children().filter(|c| c.kind() == SyntaxKind::Args) {
        for c in a.children() {
            match c.kind() {
                SyntaxKind::Named => {
                    let name = c.children().next().map(|x| x.full_text().to_string()).unwrap_or_default();
                    if name == "look" {
                        if let Some(s) = c.children().find(|x| x.kind() == SyntaxKind::Str) {
                            look = Some(str_value(s));
                        }
                    }
                }
                SyntaxKind::ContentBlock => {
                    body = c.children().find(|x| x.kind() == SyntaxKind::Markup).cloned();
                }
                _ => {}
            }
        }
    }
    (look, body)
}

/// Lines of plain markup; heading and raw are reported so the player can pick a tag.
struct Words {
    lines: Vec<String>,
    heading: bool,
    raw: Option<String>,
}

fn collect(n: &SyntaxNode, w: &mut Words) {
    match n.kind() {
        SyntaxKind::Heading => {
            w.heading = true;
            for c in n.children().filter(|c| c.kind() != SyntaxKind::HeadingMarker) {
                collect(c, w);
            }
        }
        SyntaxKind::Linebreak | SyntaxKind::Parbreak => w.lines.push(String::new()),
        SyntaxKind::Space if w.raw.is_some() => {}
        SyntaxKind::Space => {
            let l = w.lines.last_mut().unwrap();
            if !l.is_empty() && !l.ends_with(' ') {
                l.push(' ');
            }
        }
        SyntaxKind::Raw => {
            // Typst's own dedent depends on the fence; take the text between the
            // fences and remove the indentation all its lines share.
            let lang = n.children().find(|c| c.kind() == SyntaxKind::RawLang).map(|c| c.full_text().to_string());
            w.raw = Some(lang.unwrap_or_default());
            let full = n.full_text().to_string();
            let body = full.trim_start_matches('`');
            let body = body.split_once('\n').map(|x| x.1).unwrap_or("");
            let body = body.trim_end_matches('`');
            let lines: Vec<&str> = body.lines().collect();
            let mut lines: Vec<&str> = lines.into_iter().skip_while(|l| l.trim().is_empty()).collect();
            while lines.last().map_or(false, |l| l.trim().is_empty()) {
                lines.pop();
            }
            let ind = lines
                .iter()
                .filter(|l| !l.trim().is_empty())
                .map(|l| l.len() - l.trim_start().len())
                .min()
                .unwrap_or(0);
            w.lines = lines.iter().map(|l| l.get(ind..).unwrap_or("").trim_end().to_string()).collect();
        }
        SyntaxKind::Escape => {
            let t = n.full_text().to_string();
            w.lines.last_mut().unwrap().push_str(&t[1..]);
        }
        _ if n.children().len() == 0 => w.lines.last_mut().unwrap().push_str(&n.full_text()),
        _ => {
            for c in n.children() {
                collect(c, w);
            }
        }
    }
}

fn words_of(nodes: &[SyntaxNode]) -> Option<Words> {
    let mut w = Words { lines: vec![String::new()], heading: false, raw: None };
    for n in nodes {
        collect(n, &mut w);
    }
    if w.raw.is_none() {
        w.lines = w.lines.iter().map(|l| l.trim().to_string()).collect();
        // A trailing `\` or blank lines leave empty edge lines; inner empty lines stay.
        while w.lines.first().map_or(false, |l| l.is_empty()) {
            w.lines.remove(0);
        }
        while w.lines.last().map_or(false, |l| l.is_empty()) {
            w.lines.pop();
        }
    }
    if w.lines.is_empty() {
        None
    } else {
        Some(w)
    }
}

fn push(sc: &mut Scene, sid: &str, state: Option<usize>, look: Option<String>, w: Words) {
    let id = format!("{}-e{}", sid, sc.elements.len() + 1);
    let kind = if w.raw.is_some() { "code" } else if w.heading { "heading" } else { "text" };
    let mut el = json!({
        "id": id, "kind": kind, "state": state, "look": look,
        "lines": w.lines.len(),
        "letters": w.lines.iter().map(|l| l.chars().count()).collect::<Vec<_>>(),
    });
    if let Some(lang) = &w.raw {
        el["lang"] = json!(lang);
    }
    sc.elements.push(el);
    sc.words.insert(id, json!(w.lines));
}

/// Walks one body: calls become elements, runs of plain markup between them one element.
fn body(sc: &mut Scene, sid: &str, m: &SyntaxNode, state: Option<usize>, top: bool) {
    let mut run: Vec<SyntaxNode> = vec![];
    let flush = |sc: &mut Scene, run: &mut Vec<SyntaxNode>| {
        if let Some(w) = words_of(run) {
            push(sc, sid, state, None, w);
        }
        run.clear();
    };
    for c in m.children() {
        if c.kind() == SyntaxKind::Hash {
            continue;
        }
        if c.kind() == SyntaxKind::FuncCall {
            flush(sc, &mut run);
            let (look, b) = args(c);
            match callee(c).as_str() {
                "state" if top => {
                    sc.states.push(look);
                    let i = sc.states.len() - 1;
                    if let Some(b) = b {
                        body(sc, sid, &b, Some(i), false);
                    }
                }
                "span" => {
                    if let Some(w) = b.and_then(|b| words_of(&[b])) {
                        push(sc, sid, state, look, w);
                    }
                }
                "notes" => {
                    if let Some(w) = b.and_then(|b| words_of(&[b])) {
                        sc.notes.push(w.lines.join("\n"));
                    }
                }
                other => eprintln!("unknown call #{other} in {sid}: ignored"),
            }
        } else if matches!(c.kind(), SyntaxKind::Heading | SyntaxKind::Raw) {
            // A heading or a code block is an element of its own, so a subtitle
            // under a heading is a separate element the look can size apart.
            flush(sc, &mut run);
            if let Some(w) = words_of(&[c.clone()]) {
                push(sc, sid, state, None, w);
            }
        } else {
            run.push(c.clone());
        }
    }
    flush(sc, &mut run);
}

fn main() {
    let path = std::env::args().nth(1).expect("usage: extract <file.typ>");
    let src = std::fs::read_to_string(&path).unwrap();
    let root = parse(&src);
    let errs = root.errors_and_warnings().0.len();
    if errs > 0 {
        eprintln!("{errs} parse errors");
        std::process::exit(1);
    }
    let mut scenes = vec![];
    let mut words = Map::new();
    let mut notes = Map::new();
    for c in root.children().filter(|c| c.kind() == SyntaxKind::FuncCall && callee(c) == "scene") {
        let sid = format!("s{}", scenes.len() + 1);
        let (look, b) = args(c);
        let mut sc = Scene { look, states: vec![], elements: vec![], words: Map::new(), notes: vec![] };
        if let Some(b) = b {
            body(&mut sc, &sid, &b, None, true);
        }
        scenes.push(json!({
            "id": sid, "look": sc.look,
            "states": sc.states.iter().enumerate().map(|(i, l)| json!({"index": i, "look": l})).collect::<Vec<_>>(),
            "elements": sc.elements,
        }));
        words.extend(sc.words);
        notes.insert(sid, json!(sc.notes));
    }
    println!("{}", serde_json::to_string_pretty(&json!({"structure": {"scenes": scenes}, "words": words, "notes": notes})).unwrap());
}
