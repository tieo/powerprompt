//! Walks the Typst syntax tree into chapters, scenes and elements, collecting diagnostics on the way.

use std::collections::HashSet;

use typst_syntax::{ast, DiagSpanKind, LinkedNode, Source, SyntaxKind};

use crate::ids;
use crate::lines::LineIndex;
use crate::model::{Chapter, Diagnostic, Document, Element, Inline, Kind, Scene, Severity, Words, MODEL_VERSION};
use crate::words::{raw_text, words};

/// The named arguments each powerprompt function takes.
const TALK: &[&str] = &["look", "lang"];
const CHAPTER: &[&str] = &["look", "lang"];
const SCENE: &[&str] = &["look", "lang"];
const STATE: &[&str] = &["look", "after"];
const SPAN: &[&str] = &["look"];
const NOTES: &[&str] = &[];
const TABLE: &[&str] = &["look", "columns"];
const KNOWN: &[&str] = &["talk", "chapter", "scene", "state", "span", "notes", "table"];
/// Calls that make an element inside a scene.
const ELEMENTS: &[&str] = &["state", "span", "notes", "table"];

pub(crate) struct Ctx<'a> {
    lines: LineIndex<'a>,
    diags: Vec<Diagnostic>,
}

impl Ctx<'_> {
    fn push(&mut self, severity: Severity, code: &str, message: String, r: std::ops::Range<usize>) {
        let range = self.lines.range(r);
        self.diags.push(Diagnostic { severity, code: code.into(), message, range });
    }

    pub(crate) fn err(&mut self, code: &str, message: String, n: &LinkedNode) {
        self.push(Severity::Error, code, message, n.range());
    }

    pub(crate) fn warn(&mut self, code: &str, message: String, n: &LinkedNode) {
        self.push(Severity::Warning, code, message, n.range());
    }

    /// A call that is either a powerprompt function in the wrong place or no powerprompt function at all.
    pub(crate) fn misplaced_or_unknown(&mut self, n: &LinkedNode, place: &str) {
        let name = callee(n);
        if KNOWN.contains(&name.as_str()) {
            self.err("misplaced", format!("`#{name}` cannot stand {place}"), n);
        } else {
            self.err(
                "unknown-function",
                format!(
                    "`#{name}` is no powerprompt function; use #talk, #chapter, #scene, #state, #span, #notes or #table"
                ),
                n,
            );
        }
    }

    /// Typst code (`#let`, `#x`, ...) where only words or powerprompt calls belong.
    pub(crate) fn code_in_words(&mut self, n: &LinkedNode) {
        self.err("code", "Typst code is not part of a powerprompt source; write `\\#` for a literal #".into(), n);
    }

    fn stray_label(&mut self, n: &LinkedNode) {
        self.warn("label", "a label names the call right before it: `#span[...] <name>`".into(), n);
    }
}

/// The callee's name of a `FuncCall` node, or its source text when it is no plain name.
fn callee(n: &LinkedNode) -> String {
    match n.get().cast::<ast::FuncCall>().map(|c| c.callee()) {
        Some(ast::Expr::Ident(id)) => id.as_str().to_string(),
        _ => n.children().next().map(|c| c.get().full_text().to_string()).unwrap_or_default(),
    }
}

#[derive(Default)]
struct Call<'a> {
    look: Option<String>,
    lang: Option<String>,
    columns: Option<u32>,
    after: Option<f64>,
    /// The `Markup` inside each `[...]`; only a table takes more than one.
    bodies: Vec<LinkedNode<'a>>,
}

/// A duration such as `2s`, `1.5s` or `500ms`, in ms; `None` for anything else.
fn duration_ms(s: &str) -> Option<f64> {
    let t = s.trim();
    let (num, scale) = if let Some(n) = t.strip_suffix("ms") {
        (n, 1.0)
    } else if let Some(n) = t.strip_suffix('s') {
        (n, 1000.0)
    } else {
        return None;
    };
    let num = num.trim_end();
    // Plain decimal numbers only: no sign, exponent, `inf` or `NaN`, which `f64::from_str` would take.
    if num.is_empty() || !num.chars().all(|c| c.is_ascii_digit() || c == '.') || num.matches('.').count() > 1 {
        return None;
    }
    let v: f64 = num.parse().ok()?;
    v.is_finite().then_some(v * scale)
}

/// Reads the arguments of a call, reporting any the function does not take.
fn call<'a>(ctx: &mut Ctx, n: &LinkedNode<'a>, name: &str, allowed: &[&str]) -> Call<'a> {
    let mut c = Call::default();
    let mut seen: Vec<String> = vec![];
    let Some(args) = n.children().find(|c| c.kind() == SyntaxKind::Args) else { return c };
    // An argument list with a syntax error parses into fragments; the syntax error already says what is wrong.
    let broken = args.get().diagnosis().errors;
    let mark = ctx.diags.len();
    for a in args.children() {
        match a.kind() {
            SyntaxKind::Named => {
                let key = a.get().cast::<ast::Named>().map(|x| x.name().as_str().to_string()).unwrap_or_default();
                let Some(value) = a.children().rfind(|x| x.get().cast::<ast::Expr>().is_some()) else {
                    continue;
                };
                if !allowed.contains(&key.as_str()) {
                    let takes = if allowed.is_empty() { "no arguments".to_string() } else { allowed.join(", ") };
                    ctx.err("unknown-argument", format!("`#{name}` takes no `{key}`; it takes {takes}"), &a);
                    continue;
                }
                if seen.contains(&key) {
                    ctx.err("duplicate", format!("`{key}` is given twice"), &a);
                    continue;
                }
                seen.push(key.clone());
                if key == "columns" {
                    match value.get().cast::<ast::Int>().map(|i| i.get()) {
                        Some(i) if (1..=1000).contains(&i) => c.columns = Some(i as u32),
                        _ => ctx.err("not-a-number", "columns is a whole number: columns: 3".into(), &value),
                    }
                    continue;
                }
                let s = value.get().cast::<ast::Str>().map(|s| s.get().to_string());
                if key == "after" {
                    match s.as_deref().and_then(duration_ms) {
                        Some(ms) => c.after = Some(ms),
                        None => ctx.err(
                            "not-a-duration",
                            "after is a duration in quotes, in seconds or milliseconds: after: \"2s\", after: \"500ms\"".into(),
                            &value,
                        ),
                    }
                    continue;
                }
                if s.is_none() {
                    let (code, what) = if key == "look" {
                        ("look-not-string", "a look is free text in quotes: look: \"...\"")
                    } else {
                        ("not-a-string", "lang is a language code in quotes: lang: \"de\"")
                    };
                    ctx.err(code, what.into(), &value);
                    continue;
                }
                if key == "look" {
                    c.look = s;
                } else {
                    c.lang = s;
                }
            }
            SyntaxKind::ContentBlock => {
                if name == "talk" {
                    ctx.err("unknown-argument", "`#talk` takes no [...] body; its words go in scenes".into(), &a);
                } else if !c.bodies.is_empty() && name != "table" {
                    ctx.err("duplicate", format!("`#{name}` takes one [...] body"), &a);
                } else if let Some(m) = a.children().find(|x| x.kind() == SyntaxKind::Markup) {
                    c.bodies.push(m);
                }
            }
            SyntaxKind::LeftParen | SyntaxKind::RightParen | SyntaxKind::Comma | SyntaxKind::Space => {}
            SyntaxKind::LineComment | SyntaxKind::BlockComment | SyntaxKind::Error => {}
            _ => {
                let what = if name == "table" {
                    "named arguments and [...] cells"
                } else {
                    "named arguments and one [...] body"
                };
                ctx.err("unknown-argument", format!("`#{name}` takes only {what}"), &a)
            }
        }
    }
    if broken {
        ctx.diags.truncate(mark);
    }
    c
}

/// The label right after node `i` (`#span[...] <name>`), with only spaces between: its index and name.
fn label_after(kids: &[LinkedNode], i: usize) -> Option<(usize, String)> {
    let mut k = i + 1;
    while kids.get(k).is_some_and(|n| n.kind() == SyntaxKind::Space) {
        k += 1;
    }
    let l = kids.get(k)?.get().cast::<ast::Label>()?;
    Some((k, l.get().to_string()))
}

/// A scene while it is being read; unlabeled element ids are local (`sp1`) until the scene's id is known.
struct Build {
    elements: Vec<Element>,
    states: u32,
    counters: [u32; 7],
    /// Labels used in this scene, with the step of each use.
    labels: Vec<(String, Option<u32>)>,
}

impl Build {
    fn id(&mut self, kind: Kind) -> String {
        let (i, p) = match kind {
            Kind::State => (0, "st"),
            Kind::Span => (1, "sp"),
            Kind::Text => (2, "t"),
            Kind::Code => (3, "c"),
            Kind::Notes => (4, "n"),
            Kind::Table => (5, "tb"),
            Kind::Cell => (6, "cl"),
        };
        self.counters[i] += 1;
        format!("{p}{}", self.counters[i])
    }

    #[allow(clippy::too_many_arguments)]
    fn push(
        &mut self,
        kind: Kind,
        label: Option<String>,
        parent: Option<&str>,
        state: Option<u32>,
        range: crate::model::Range,
    ) -> usize {
        let id = match &label {
            Some(l) => l.clone(),
            None => self.id(kind),
        };
        self.elements.push(Element {
            id,
            label,
            kind,
            parent: parent.map(String::from),
            state,
            look: None,
            words: None,
            lang: None,
            columns: None,
            after: None,
            range,
        });
        self.elements.len() - 1
    }
}

/// What a node of a body is.
#[derive(Clone, Copy, PartialEq)]
enum Part {
    Element,
    Words,
    Skip,
}

fn part(n: &LinkedNode, after_hash: bool) -> Part {
    match n.kind() {
        SyntaxKind::FuncCall if ELEMENTS.contains(&callee(n).as_str()) => Part::Element,
        SyntaxKind::FuncCall => Part::Skip,
        SyntaxKind::Raw if n.get().cast::<ast::Raw>().is_some_and(|r| r.block()) => Part::Element,
        SyntaxKind::Hash | SyntaxKind::Label | SyntaxKind::LineComment | SyntaxKind::BlockComment => Part::Skip,
        _ if after_hash => Part::Skip,
        _ => Part::Words,
    }
}

struct Parser<'c, 's> {
    ctx: &'c mut Ctx<'s>,
}

impl Parser<'_, '_> {
    /// Reads a body. Without elements in it, its words are returned for the owner; with elements, its loose text
    /// becomes text elements beside them.
    fn body<'a>(
        &mut self,
        b: &mut Build,
        m: &LinkedNode<'a>,
        parent: Option<&str>,
        state: Option<u32>,
        top: bool,
    ) -> Option<Words> {
        let kids: Vec<LinkedNode<'a>> = m.children().collect();
        let mut hash = false;
        let parts: Vec<Part> = kids
            .iter()
            .map(|n| {
                let p = part(n, hash);
                hash = n.kind() == SyntaxKind::Hash;
                p
            })
            .collect();
        // Labels right after an element name it; any other label is reported.
        let mut labels: Vec<Option<String>> = vec![None; kids.len()];
        let mut consumed: HashSet<usize> = HashSet::new();
        let mut steps = b.states;
        for (i, p) in parts.iter().enumerate() {
            if *p == Part::Element {
                // A state's label belongs to the step it opens.
                let own = if top && kids[i].kind() == SyntaxKind::FuncCall && callee(&kids[i]) == "state" {
                    steps += 1;
                    Some(steps)
                } else {
                    state
                };
                if let Some((k, l)) = label_after(&kids, i) {
                    consumed.insert(k);
                    labels[i] = self.check_label(b, &kids[k], l, own);
                }
            }
        }
        let mut hash = false;
        for (i, n) in kids.iter().enumerate() {
            match n.kind() {
                SyntaxKind::FuncCall if !ELEMENTS.contains(&callee(n).as_str()) => {
                    self.ctx.misplaced_or_unknown(n, "inside a scene")
                }
                SyntaxKind::Label if !consumed.contains(&i) => self.ctx.stray_label(n),
                SyntaxKind::FuncCall | SyntaxKind::Label => {}
                SyntaxKind::Hash | SyntaxKind::LineComment | SyntaxKind::BlockComment | SyntaxKind::Error => {}
                _ if hash => self.ctx.code_in_words(n),
                _ => {}
            }
            hash = n.kind() == SyntaxKind::Hash;
        }
        if !parts.contains(&Part::Element) {
            let run: Vec<LinkedNode> =
                kids.iter().zip(&parts).filter(|(_, p)| **p == Part::Words).map(|(n, _)| n.clone()).collect();
            return words(self.ctx, &run);
        }
        let mut run: Vec<LinkedNode<'a>> = vec![];
        for (i, (n, p)) in kids.iter().zip(&parts).enumerate() {
            match p {
                Part::Words => run.push(n.clone()),
                Part::Skip => {}
                Part::Element => {
                    self.flush(b, &mut run, parent, state);
                    self.element(b, n, labels[i].take(), parent, state, top);
                }
            }
        }
        self.flush(b, &mut run, parent, state);
        None
    }

    /// An element label must not look generated. It may repeat in other scenes and in other states of its scene,
    /// which carries the element across them; within one step it names one element.
    fn check_label(&mut self, b: &mut Build, n: &LinkedNode, l: String, state: Option<u32>) -> Option<String> {
        if ids::is_generated(&l) {
            self.ctx.err("label", format!("`<{l}>` looks like a generated id; choose another name"), n);
            return None;
        }
        if b.labels.iter().any(|(x, s)| *x == l && (s.is_none() || state.is_none() || *s == state)) {
            self.ctx.err("label", format!("`<{l}>` names another element shown at the same time already"), n);
            return None;
        }
        b.labels.push((l.clone(), state));
        Some(l)
    }

    fn flush<'a>(&mut self, b: &mut Build, run: &mut Vec<LinkedNode<'a>>, parent: Option<&str>, state: Option<u32>) {
        let nodes = std::mem::take(run);
        let Some(w) = words(self.ctx, &nodes) else { return };
        let visible: Vec<_> =
            nodes.iter().filter(|n| !matches!(n.kind(), SyntaxKind::Space | SyntaxKind::Parbreak)).collect();
        let range = visible.first().unwrap().offset()..visible.last().unwrap().range().end;
        let at = b.push(Kind::Text, None, parent, state, self.ctx.lines.range(range));
        b.elements[at].words = Some(w);
    }

    fn element<'a>(
        &mut self,
        b: &mut Build,
        n: &LinkedNode<'a>,
        label: Option<String>,
        parent: Option<&str>,
        state: Option<u32>,
        top: bool,
    ) {
        let range = self.ctx.lines.range(n.range());
        if n.kind() == SyntaxKind::Raw {
            let raw = n.get().cast::<ast::Raw>().unwrap();
            let text = raw_text(raw);
            let at = b.push(Kind::Code, label, parent, state, range);
            b.elements[at].words = Some(Words { inline: vec![Inline::Text { v: text.clone() }], plain: text });
            b.elements[at].lang = raw.lang().map(|l| l.get().to_string());
            return;
        }
        let name = callee(n);
        let (kind, allowed) = match name.as_str() {
            "state" if top => (Kind::State, STATE),
            "state" => {
                self.ctx.err(
                    "misplaced",
                    "`#state` belongs directly in a `#scene`; it is read as a span here".into(),
                    n,
                );
                (Kind::Span, STATE)
            }
            "span" => (Kind::Span, SPAN),
            "table" => (Kind::Table, TABLE),
            _ => (Kind::Notes, NOTES),
        };
        let c = call(self.ctx, n, &name, allowed);
        let state = if kind == Kind::State {
            b.states += 1;
            Some(b.states)
        } else {
            state
        };
        let at = b.push(kind, label, parent, state, range);
        b.elements[at].look = c.look;
        b.elements[at].columns = c.columns;
        if kind == Kind::State {
            b.elements[at].after = c.after;
        }
        let id = b.elements[at].id.clone();
        match kind {
            Kind::Table => {
                for cell in &c.bodies {
                    let r = self.ctx.lines.range(cell.range());
                    let k = b.push(Kind::Cell, None, Some(&id), state, r);
                    let cid = b.elements[k].id.clone();
                    let w = self.body(b, cell, Some(&cid), state, false);
                    b.elements[k].words = w;
                }
            }
            Kind::Notes => {
                let Some(body) = c.bodies.first() else { return };
                let kids: Vec<_> = body.children().collect();
                for k in kids.iter().filter(|k| k.kind() == SyntaxKind::FuncCall) {
                    self.ctx.misplaced_or_unknown(k, "inside `#notes`");
                }
                let run: Vec<_> = kids.into_iter().filter(|k| k.kind() != SyntaxKind::FuncCall).collect();
                b.elements[at].words = words(self.ctx, &run);
            }
            _ => {
                let Some(body) = c.bodies.first() else { return };
                let w = self.body(b, body, Some(&id), state, false);
                b.elements[at].words = w;
            }
        }
    }
}

/// Top-level state: the talk settings, chapters and scenes read so far, and the names already taken.
struct Top {
    doc: Document,
    talk: bool,
    names: HashSet<String>,
}

/// Parses a source. With `prev`, the model of an earlier version of the same file, unlabeled scenes keep the ids
/// they had there (see the crate README for the scheme).
pub fn parse(src: &str, prev: Option<&Document>) -> Document {
    let source = Source::detached(src.to_string());
    let mut ctx = Ctx { lines: LineIndex::new(src), diags: vec![] };
    syntax_diagnostics(&source, &mut ctx);

    let root = LinkedNode::new(source.root());
    let mut top = Top {
        doc: Document {
            version: MODEL_VERSION,
            look: None,
            lang: None,
            chapters: vec![],
            scenes: vec![],
            carried: vec![],
            next_scene: 1,
            diagnostics: vec![],
        },
        talk: false,
        names: HashSet::new(),
    };
    level(&mut ctx, &mut top, &root.children().collect::<Vec<_>>(), None);
    let mut doc = top.doc;
    doc.next_scene = ids::assign(&mut doc.scenes, prev);
    check_element_labels(&mut ctx, &doc, &top.names);
    doc.carried = ids::carried(&doc.scenes);
    ctx.diags.sort_by_key(|d| (d.range.start, d.range.end));
    doc.diagnostics = ctx.diags;
    doc
}

/// Reads the top level of the file, or the body of a chapter.
fn level(ctx: &mut Ctx, top: &mut Top, kids: &[LinkedNode], chapter: Option<&str>) {
    let place = if chapter.is_some() { "inside a `#chapter`" } else { "outside a `#scene`" };
    let mut stray = false;
    let mut hash = false;
    let mut consumed: HashSet<usize> = HashSet::new();
    for (i, n) in kids.iter().enumerate() {
        let after_hash = std::mem::replace(&mut hash, false);
        match n.kind() {
            SyntaxKind::Hash => {
                hash = true;
                continue;
            }
            SyntaxKind::Space | SyntaxKind::Parbreak | SyntaxKind::LineComment | SyntaxKind::BlockComment => continue,
            SyntaxKind::Error => continue,
            SyntaxKind::FuncCall => {
                let name = callee(n);
                let label = || label_after(kids, i);
                match name.as_str() {
                    "scene" => {
                        let label = label();
                        let label = label.and_then(|(k, l)| {
                            consumed.insert(k);
                            name_label(ctx, top, &kids[k], l, "scene")
                        });
                        let s = scene(ctx, n, label, chapter);
                        top.doc.scenes.push(s);
                    }
                    "chapter" if chapter.is_none() => {
                        let label = label().and_then(|(k, l)| {
                            consumed.insert(k);
                            name_label(ctx, top, &kids[k], l, "chapter")
                        });
                        let c = call(ctx, n, "chapter", CHAPTER);
                        let id = label.clone().unwrap_or_else(|| format!("ch{}", top.doc.chapters.len() + 1));
                        top.doc.chapters.push(Chapter {
                            id: id.clone(),
                            label,
                            look: c.look,
                            lang: c.lang,
                            range: ctx.lines.range(n.range()),
                        });
                        if let Some(body) = c.bodies.first() {
                            level(ctx, top, &body.children().collect::<Vec<_>>(), Some(&id));
                        }
                    }
                    "talk" if chapter.is_none() => {
                        if top.talk {
                            ctx.err("duplicate", "a file has one `#talk`".into(), n);
                        } else {
                            top.talk = true;
                            let c = call(ctx, n, "talk", TALK);
                            top.doc.look = c.look;
                            top.doc.lang = c.lang;
                        }
                    }
                    _ => ctx.misplaced_or_unknown(n, place),
                }
            }
            SyntaxKind::ModuleImport if chapter.is_none() => {}
            SyntaxKind::Label if consumed.contains(&i) => {}
            SyntaxKind::Label => ctx.stray_label(n),
            SyntaxKind::LetBinding | SyntaxKind::SetRule | SyntaxKind::ShowRule | SyntaxKind::ModuleInclude => {
                ctx.warn("ignored", "powerprompt ignores Typst rules and bindings".into(), n)
            }
            _ if after_hash => ctx.code_in_words(n),
            _ => {
                if !stray {
                    ctx.warn("outside-scene", "words outside a `#scene` are not shown".into(), n);
                }
                stray = true;
                continue;
            }
        }
        stray = false;
    }
}

/// A scene or chapter label: not of a generated form and not taken by another scene or chapter.
fn name_label(ctx: &mut Ctx, top: &mut Top, n: &LinkedNode, l: String, what: &str) -> Option<String> {
    if ids::is_generated(&l) {
        ctx.err("label", format!("`<{l}>` looks like a generated id; choose another name"), n);
        return None;
    }
    if !top.names.insert(l.clone()) {
        ctx.err("label", format!("`<{l}>` names another scene or chapter already; a {what} needs its own"), n);
        return None;
    }
    Some(l)
}

/// Element labels share one namespace with scenes and chapters, so an id names one thing.
fn check_element_labels(ctx: &mut Ctx, doc: &Document, names: &HashSet<String>) {
    for s in &doc.scenes {
        for e in &s.elements {
            if let Some(l) = &e.label {
                if names.contains(l) {
                    let range = e.range;
                    ctx.diags.push(Diagnostic {
                        severity: Severity::Error,
                        code: "label".into(),
                        message: format!("`<{l}>` names a scene or chapter too; an element needs its own name"),
                        range,
                    });
                }
            }
        }
    }
}

fn scene(ctx: &mut Ctx, n: &LinkedNode, label: Option<String>, chapter: Option<&str>) -> Scene {
    let c = call(ctx, n, "scene", SCENE);
    let mut b = Build { elements: vec![], states: 0, counters: [0; 7], labels: vec![] };
    let words = match c.bodies.first() {
        Some(body) => Parser { ctx }.body(&mut b, body, None, None, true),
        None => None,
    };
    Scene {
        id: String::new(),
        label,
        look: c.look,
        lang: c.lang,
        chapter: chapter.map(String::from),
        states: b.states,
        words,
        elements: b.elements,
        range: ctx.lines.range(n.range()),
    }
}

fn syntax_diagnostics(source: &Source, ctx: &mut Ctx) {
    let (errors, warnings) = source.root().errors_and_warnings();
    for d in errors.into_iter().chain(warnings) {
        let range = match d.span.get() {
            DiagSpanKind::Number { num, sub_range, .. } => source.range(num, sub_range).unwrap_or(0..0),
            DiagSpanKind::Range { range, .. } => range,
            DiagSpanKind::Detached => 0..0,
        };
        let mut message = d.message.to_string();
        for h in &d.hints {
            message.push_str(&format!(" (hint: {})", h.v));
        }
        let severity = if d.is_error { Severity::Error } else { Severity::Warning };
        ctx.push(severity, "syntax", message, range);
    }
}
