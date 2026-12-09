//! The benchmark collection as parser tests: every source under bench/ parses without errors, and each talk's edit
//! script (bench/talks/*.edits.json) is replayed step by step, checking the diff against what the step expects.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use pp_syntax::{diff, parse, Document, Severity};
use serde_json::Value;
use typst_syntax::{LinkedNode, SyntaxKind};

fn bench() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../bench")
}

fn sources() -> Vec<PathBuf> {
    let mut out = vec![];
    for dir in ["scenes", "talks"] {
        for e in std::fs::read_dir(bench().join(dir)).unwrap() {
            let p = e.unwrap().path();
            if p.extension().is_some_and(|x| x == "typ") {
                out.push(p);
            }
        }
    }
    out.sort();
    out
}

fn errors(doc: &Document) -> Vec<String> {
    doc.diagnostics
        .iter()
        .filter(|d| d.severity == Severity::Error)
        .map(|d| format!("{}:{} {} {}", d.range.line, d.range.col, d.code, d.message))
        .collect()
}

#[test]
fn every_bench_source_parses_without_errors() {
    let files = sources();
    assert!(files.len() >= 30, "bench has {} sources", files.len());
    let mut failed = vec![];
    for f in &files {
        let doc = parse(&std::fs::read_to_string(f).unwrap(), None);
        let e = errors(&doc);
        if !e.is_empty() || doc.scenes.is_empty() {
            failed.push(format!("{}: {e:?}", f.display()));
        }
    }
    assert!(failed.is_empty(), "{}", failed.join("\n"));
    eprintln!("bench: {} sources parse without errors", files.len());
}

/// Byte offset of a UTF-16 offset.
fn byte_at(src: &str, u16: u32) -> usize {
    let mut n = 0u32;
    for (i, c) in src.char_indices() {
        if n >= u16 {
            return i;
        }
        n += c.len_utf16() as u32;
    }
    src.len()
}

/// The bytes a scene occupies, from the start of its line through its label.
fn scene_span(src: &str, doc: &Document, id: &str) -> (usize, usize) {
    let s = doc.scenes.iter().find(|s| s.id == id).unwrap_or_else(|| panic!("no scene {id}"));
    let start = byte_at(src, s.range.start) - 1;
    assert_eq!(&src[start..start + 1], "#");
    let line = src[..start].rfind('\n').map_or(0, |i| i + 1);
    let start = if src[line..start].trim().is_empty() { line } else { start };
    let end = byte_at(src, s.range.end);
    let end = match &s.label {
        Some(l) => end + src[end..].find(&format!("<{l}>")).unwrap() + l.len() + 2,
        None => end,
    };
    (start, end)
}

fn once(src: &str, find: &str) -> usize {
    assert_eq!(src.matches(find).count(), 1, "`{find}` must occur once");
    src.find(find).unwrap()
}

/// Rewrites every word of the source (text in markup, never code, looks or labels) and sets every language.
fn translate(src: &str, to: &str) -> String {
    let root = typst_syntax::parse(src);
    let mut texts = vec![];
    fn walk(n: &LinkedNode, out: &mut Vec<std::ops::Range<usize>>) {
        if n.kind() == SyntaxKind::Text && n.parent_kind() != Some(SyntaxKind::Raw) {
            out.push(n.range());
        }
        for c in n.children() {
            walk(&c, out);
        }
    }
    walk(&LinkedNode::new(&root), &mut texts);
    let mut out = src.to_string();
    for r in texts.into_iter().rev() {
        let t = format!("Ü{}", &src[r.clone()]);
        out.replace_range(r, &t);
    }
    for from in ["en", "de"] {
        out = out.replace(&format!("lang: \"{from}\""), &format!("lang: \"{to}\""));
    }
    out
}

fn apply(src: &str, doc: &Document, e: &Value) -> String {
    let s = |k: &str| e[k].as_str().unwrap_or_else(|| panic!("edit {} has no {k}", e["n"]));
    let mut out = src.to_string();
    match s("kind") {
        "word" | "look" => {
            let at = once(src, s("find"));
            out.replace_range(at..at + s("find").len(), s("replace"));
        }
        "add-state" => {
            let at = once(src, s("after")) + s("after").len();
            out.insert_str(at, &format!("\n{}", s("source")));
        }
        "insert-scene" => {
            let (_, end) = scene_span(src, doc, s("after"));
            out.insert_str(end, &format!("\n\n{}", s("source")));
        }
        "remove-scene" => {
            let (a, b) = scene_span(src, doc, s("scene"));
            out.replace_range(a..b, "");
        }
        "move-scene" => {
            let (a, b) = scene_span(src, doc, s("scene"));
            let block = src[a..b].to_string();
            out.replace_range(a..b, "");
            let cut = parse(&out, Some(doc));
            let (_, end) = scene_span(&out, &cut, s("after"));
            out.insert_str(end, &format!("\n\n{block}"));
        }
        "translate" => out = translate(src, s("to")),
        k => panic!("unknown edit kind {k}"),
    }
    out
}

fn all_ids(doc: &Document) -> BTreeSet<String> {
    let mut ids: BTreeSet<String> = doc.chapters.iter().map(|c| c.id.clone()).collect();
    for s in &doc.scenes {
        ids.insert(s.id.clone());
        ids.extend(s.elements.iter().map(|e| e.id.clone()));
    }
    ids
}

fn set(v: &Value) -> BTreeSet<String> {
    v.as_array().unwrap().iter().map(|x| x.as_str().unwrap().to_string()).collect()
}

fn replay(name: &str) {
    let dir = bench().join("talks");
    let script: Value =
        serde_json::from_str(&std::fs::read_to_string(dir.join(format!("{name}.edits.json"))).unwrap()).unwrap();
    let mut src = std::fs::read_to_string(dir.join(script["talk"].as_str().unwrap())).unwrap();
    let mut doc = parse(&src, None);
    assert!(errors(&doc).is_empty(), "{name}: {:?}", errors(&doc));
    let mut failed = vec![];
    for e in script["edits"].as_array().unwrap() {
        let step =
            format!("{name} edit {} ({}): {}", e["n"], e["kind"].as_str().unwrap(), e["what"].as_str().unwrap_or(""));
        let next_src = apply(&src, &doc, e);
        let next = parse(&next_src, Some(&doc));
        let errs = errors(&next);
        assert!(errs.is_empty(), "{step}: {errs:?}");
        let d = diff(&doc, &next);
        let got: BTreeSet<String> = d.regenerate.iter().cloned().collect();
        let want = set(&e["regenerates"]);
        let forbidden: BTreeSet<_> = set(&e["mustNotRegenerate"]).intersection(&got).cloned().collect();
        let ids = all_ids(&next);
        let lost: Vec<_> = set(&e["idsStay"]).into_iter().filter(|i| !ids.contains(i)).collect();
        if got != want || !forbidden.is_empty() || !lost.is_empty() {
            failed.push(format!("{step}\n  regenerate {got:?}\n  expected   {want:?}\n  forbidden  {forbidden:?}\n  lost ids   {lost:?}"));
        }
        src = next_src;
        doc = next;
    }
    assert!(failed.is_empty(), "{}", failed.join("\n"));
}

#[test]
fn replay_clocks() {
    replay("clocks");
}

#[test]
fn replay_gesetz() {
    replay("gesetz");
}

#[test]
fn replay_sunlight() {
    replay("sunlight");
}
