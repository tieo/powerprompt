//! Reads powerprompt Typst sources and prints one JSON document:
//!   structure  scenes with ids, kinds, looks, line and letter counts, and the talk and
//!              chapter looks around each scene (what a model may see)
//!   words      per scene, element id -> lines (what only the player inserts)
//!   notes      per scene, the speaker notes
//! Ids come from labels (`<name>`) where the source gives them, else from the element's
//! position, never from its words, so a text edit keeps every id and every look. The
//! same label in several scenes names one element carried from scene to scene, so words
//! are kept per scene.
//!
//! Words are taken per `[...]` content node, every leaf in source order, so they equal
//! the source text with only the markup syntax removed. A line break in the source
//! starts a new line, as the author laid the words out.
use serde_json::{json, Map, Value};
use typst_syntax::{parse, SyntaxKind, SyntaxNode};

fn callee(n: &SyntaxNode) -> String {
    n.children().next().map(|c| c.full_text().to_string()).unwrap_or_default()
}

fn str_value(n: &SyntaxNode) -> String {
    let t = n.full_text().to_string();
    let inner = &t[1..t.len() - 1];
    inner.replace("\\\"", "\"").replace("\\\\", "\\")
}

/// Named string or integer arguments and the content blocks of a call.
struct Args {
    named: Map<String, Value>,
    bodies: Vec<SyntaxNode>,
}

fn args(n: &SyntaxNode) -> Args {
    let mut a = Args { named: Map::new(), bodies: vec![] };
    for list in n.children().filter(|c| c.kind() == SyntaxKind::Args) {
        for c in list.children() {
            match c.kind() {
                SyntaxKind::Named => {
                    let name = c.children().next().map(|x| x.full_text().to_string()).unwrap_or_default();
                    if let Some(s) = c.children().find(|x| x.kind() == SyntaxKind::Str) {
                        a.named.insert(name, json!(str_value(s)));
                    } else if let Some(i) = c.children().find(|x| x.kind() == SyntaxKind::Int) {
                        a.named.insert(name, json!(i.full_text().parse::<i64>().unwrap_or(0)));
                    }
                }
                SyntaxKind::ContentBlock => {
                    if let Some(m) = c.children().find(|x| x.kind() == SyntaxKind::Markup) {
                        a.bodies.push(m.clone());
                    }
                }
                _ => {}
            }
        }
    }
    a
}

fn look(a: &Args) -> Option<String> {
    a.named.get("look").and_then(|v| v.as_str()).map(|s| s.to_string())
}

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
        SyntaxKind::ListItem => {
            for c in n.children().filter(|c| c.kind() != SyntaxKind::ListMarker) {
                collect(c, w);
            }
        }
        SyntaxKind::Linebreak | SyntaxKind::Parbreak => w.lines.push(String::new()),
        SyntaxKind::Space if w.raw.is_some() => {}
        SyntaxKind::Space => {
            if n.full_text().contains('\n') {
                w.lines.push(String::new());
            } else {
                let l = w.lines.last_mut().unwrap();
                if !l.is_empty() && !l.ends_with(' ') {
                    l.push(' ');
                }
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
            let mut lines: Vec<&str> = body.lines().skip_while(|l| l.trim().is_empty()).collect();
            while lines.last().map_or(false, |l| l.trim().is_empty()) {
                lines.pop();
            }
            let ind = lines.iter().filter(|l| !l.trim().is_empty()).map(|l| l.len() - l.trim_start().len()).min().unwrap_or(0);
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
        w.lines = w.lines.iter().map(|l| l.trim().to_string()).filter(|l| !l.is_empty()).collect();
    }
    if w.lines.is_empty() {
        None
    } else {
        Some(w)
    }
}

struct El {
    label: Option<String>,
    kind: &'static str,
    state: Option<usize>,
    look: Option<String>,
    lines: Vec<String>,
    lang: Option<String>,
    columns: Option<i64>,
}

struct Scene {
    look: Option<String>,
    states: Vec<Option<String>>,
    elements: Vec<El>,
    notes: Vec<String>,
}

fn push_words(sc: &mut Scene, state: Option<usize>, look: Option<String>, w: Words, kind_override: Option<&'static str>) {
    let kind = kind_override.unwrap_or(if w.raw.is_some() { "code" } else if w.heading { "heading" } else { "text" });
    sc.elements.push(El { label: None, kind, state, look, lang: w.raw.clone(), lines: w.lines, columns: None });
}

fn is_list_item(c: &SyntaxNode) -> bool {
    c.kind() == SyntaxKind::ListItem
}

/// One body: calls, headings, code, lists and paragraphs each become an element.
fn body(sc: &mut Scene, m: &SyntaxNode, state: Option<usize>, top: bool) {
    let kids: Vec<SyntaxNode> = m.children().cloned().collect();
    let mut run: Vec<SyntaxNode> = vec![];
    let mut list: Vec<SyntaxNode> = vec![];
    let flush_run = |sc: &mut Scene, run: &mut Vec<SyntaxNode>| {
        if let Some(w) = words_of(run) {
            push_words(sc, state, None, w, None);
        }
        run.clear();
    };
    let flush_list = |sc: &mut Scene, list: &mut Vec<SyntaxNode>| {
        if !list.is_empty() {
            let lines: Vec<String> = list.iter().filter_map(|i| words_of(&[i.clone()])).map(|w| w.lines.join(" ")).collect();
            sc.elements.push(El { label: None, kind: "list", state, look: None, lines, lang: None, columns: None });
        }
        list.clear();
    };
    for c in kids.iter() {
        match c.kind() {
            SyntaxKind::Hash => continue,
            SyntaxKind::Label => {
                // A label names the element made just before it.
                flush_run(sc, &mut run);
                flush_list(sc, &mut list);
                let name = c.full_text().trim_start_matches('<').trim_end_matches('>').to_string();
                if let Some(e) = sc.elements.last_mut() {
                    e.label = Some(name);
                }
            }
            SyntaxKind::FuncCall => {
                flush_run(sc, &mut run);
                flush_list(sc, &mut list);
                let a = args(c);
                match callee(c).as_str() {
                    "state" if top => {
                        sc.states.push(look(&a));
                        let i = sc.states.len() - 1;
                        for b in &a.bodies {
                            body(sc, b, Some(i), false);
                        }
                    }
                    "span" => {
                        if let Some(w) = words_of(&a.bodies) {
                            push_words(sc, state, look(&a), w, None);
                        }
                    }
                    "table" => {
                        let lines: Vec<String> = a.bodies.iter().map(|b| words_of(&[b.clone()]).map(|w| w.lines.join(" ")).unwrap_or_default()).collect();
                        let cols = a.named.get("columns").and_then(|v| v.as_i64()).unwrap_or(1);
                        sc.elements.push(El { label: None, kind: "table", state, look: look(&a), lines, lang: None, columns: Some(cols) });
                    }
                    "notes" => {
                        if let Some(w) = words_of(&a.bodies) {
                            sc.notes.push(w.lines.join("\n"));
                        }
                    }
                    other => eprintln!("unknown call #{other}: ignored"),
                }
            }
            SyntaxKind::Heading | SyntaxKind::Raw => {
                flush_run(sc, &mut run);
                flush_list(sc, &mut list);
                if let Some(w) = words_of(&[c.clone()]) {
                    push_words(sc, state, None, w, None);
                }
            }
            _ if is_list_item(c) => {
                flush_run(sc, &mut run);
                list.push(c.clone());
            }
            SyntaxKind::Parbreak => {
                flush_run(sc, &mut run);
                flush_list(sc, &mut list);
            }
            SyntaxKind::Space if !list.is_empty() && run.is_empty() => {}
            _ => {
                flush_list(sc, &mut list);
                run.push(c.clone());
            }
        }
    }
    flush_run(sc, &mut run);
    flush_list(sc, &mut list);
}

struct Ctx {
    talk_look: Option<String>,
    lang: Option<String>,
    chapter_look: Option<String>,
}

fn scenes_in(m: &SyntaxNode, ctx: &mut Ctx, out: &mut Vec<(Scene, Option<String>, Option<String>)>) {
    for c in m.children() {
        match c.kind() {
            SyntaxKind::FuncCall => {
                let a = args(c);
                match callee(c).as_str() {
                    "talk" => {
                        ctx.talk_look = look(&a);
                        ctx.lang = a.named.get("lang").and_then(|v| v.as_str()).map(|s| s.to_string());
                    }
                    "chapter" => {
                        let saved = ctx.chapter_look.take();
                        ctx.chapter_look = look(&a);
                        for b in &a.bodies {
                            scenes_in(b, ctx, out);
                        }
                        ctx.chapter_look = saved;
                    }
                    "scene" => {
                        let mut sc = Scene { look: look(&a), states: vec![], elements: vec![], notes: vec![] };
                        for b in &a.bodies {
                            body(&mut sc, b, None, true);
                        }
                        out.push((sc, None, ctx.chapter_look.clone()));
                    }
                    "import" => {}
                    other => eprintln!("unknown top-level call #{other}: ignored"),
                }
            }
            SyntaxKind::Label => {
                if let Some(last) = out.last_mut() {
                    last.1 = Some(c.full_text().trim_start_matches('<').trim_end_matches('>').to_string());
                }
            }
            _ => {}
        }
    }
}

fn main() {
    let mut scenes = vec![];
    let mut words = Map::new();
    let mut notes = Map::new();
    for path in std::env::args().skip(1) {
        let src = std::fs::read_to_string(&path).unwrap();
        let root = parse(&src);
        let errs = root.errors_and_warnings().0.len();
        if errs > 0 {
            eprintln!("{path}: {errs} parse errors");
            std::process::exit(1);
        }
        let base = std::path::Path::new(&path).file_stem().unwrap().to_string_lossy().to_string();
        let tier = src.lines().find_map(|l| l.strip_prefix("// tier:")).map(|t| t.trim().to_string());
        let mut ctx = Ctx { talk_look: None, lang: None, chapter_look: None };
        let mut found = vec![];
        scenes_in(&root, &mut ctx, &mut found);
        let n = found.len();
        for (i, (sc, label, chapter_look)) in found.into_iter().enumerate() {
            let sid = match (&label, n) {
                (Some(l), _) => format!("{base}-{l}"),
                (None, 1) => base.clone(),
                (None, _) => format!("{base}-{}", i + 1),
            };
            let mut w = Map::new();
            // A label used in several states of one scene names one element whose words
            // change by state: it keeps its first position, and its words are kept per state.
            let mut merged: Vec<&El> = vec![];
            let mut by_state: std::collections::HashMap<String, Vec<(Option<usize>, &El)>> = Default::default();
            for e in &sc.elements {
                if let Some(l) = &e.label {
                    let first = !by_state.contains_key(l);
                    by_state.entry(l.clone()).or_default().push((e.state, e));
                    if !first {
                        continue;
                    }
                }
                merged.push(e);
            }
            let els: Vec<Value> = merged
                .iter()
                .enumerate()
                .map(|(k, e)| {
                    let id = e.label.clone().unwrap_or(format!("{sid}-e{}", k + 1));
                    let multi = e.label.as_ref().and_then(|l| by_state.get(l)).filter(|v| v.len() > 1);
                    if let Some(v) = multi {
                        let mut ws = Map::new();
                        for (st, x) in v {
                            ws.insert(st.map(|i| i.to_string()).unwrap_or_default(), json!(x.lines));
                        }
                        w.insert(id.clone(), json!({ "byState": ws }));
                    } else {
                        w.insert(id.clone(), json!(e.lines));
                    }
                    let mut v = json!({
                        "id": id, "kind": e.kind, "state": e.state, "look": e.look,
                        "lines": e.lines.len(),
                        "letters": e.lines.iter().map(|l| l.chars().count()).collect::<Vec<_>>(),
                    });
                    if e.label.is_some() {
                        v["carried"] = json!(true);
                    }
                    if let Some(vs) = multi {
                        v["states"] = json!(vs.iter().map(|(st, _)| st).collect::<Vec<_>>());
                        v["letters"] = json!(vs.iter().map(|(st, x)| (st.map(|i| i.to_string()).unwrap_or_default(), json!(x.lines.iter().map(|l| l.chars().count()).collect::<Vec<_>>()))).collect::<Map<String, Value>>());
                    }
                    if let Some(l) = &e.lang {
                        v["lang"] = json!(l);
                    }
                    if let Some(c) = e.columns {
                        v["columns"] = json!(c);
                    }
                    v
                })
                .collect();
            scenes.push(json!({
                "id": sid, "file": path, "tier": tier, "look": sc.look,
                "context": { "talkLook": ctx.talk_look, "lang": ctx.lang, "chapterLook": chapter_look },
                "states": sc.states.iter().enumerate().map(|(i, l)| json!({"index": i, "look": l})).collect::<Vec<_>>(),
                "elements": els,
            }));
            words.insert(sid.clone(), Value::Object(w));
            notes.insert(sid, json!(sc.notes));
        }
    }
    println!("{}", serde_json::to_string_pretty(&json!({"structure": {"scenes": scenes}, "words": words, "notes": notes})).unwrap());
}
