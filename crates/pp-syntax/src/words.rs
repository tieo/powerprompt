//! Turns the markup of one `[...]` (or one run of loose markup) into `Words`: the inline structure and the plain text.

use typst_syntax::{ast, LinkedNode, SyntaxKind};

use crate::model::{Inline, Words};
use crate::parse::Ctx;

/// The words of a run of markup nodes, or `None` when they hold no visible text.
pub(crate) fn words(ctx: &mut Ctx, nodes: &[LinkedNode]) -> Option<Words> {
    let inline = normalize(convert(ctx, nodes));
    if inline.is_empty() {
        return None;
    }
    let mut p = Plain::default();
    p.push(&inline);
    Some(Words { plain: p.out, inline })
}

/// The children of `n`'s first `Markup` child (the body of strong, emph, heading and list items).
fn markup_of(ctx: &mut Ctx, n: &LinkedNode) -> Vec<Inline> {
    match n.children().find(|c| c.kind() == SyntaxKind::Markup) {
        Some(m) => normalize(convert(ctx, &m.children().collect::<Vec<_>>())),
        None => vec![],
    }
}

fn convert(ctx: &mut Ctx, nodes: &[LinkedNode]) -> Vec<Inline> {
    let mut out = vec![];
    let mut after_hash = false;
    for n in nodes {
        let hash = std::mem::replace(&mut after_hash, false);
        match n.kind() {
            SyntaxKind::Hash => after_hash = true,
            SyntaxKind::Text => out.push(Inline::Text { v: n.get().leaf_text().to_string() }),
            SyntaxKind::Space => out.push(Inline::Text { v: " ".into() }),
            SyntaxKind::Linebreak => out.push(Inline::Br),
            SyntaxKind::Parbreak => out.push(Inline::Par),
            SyntaxKind::Escape => {
                let c = n.get().cast::<ast::Escape>().map(|e| e.get()).unwrap_or_default();
                out.push(Inline::Text { v: c.to_string() });
            }
            SyntaxKind::Shorthand => {
                let c = n.get().cast::<ast::Shorthand>().map(|e| e.get()).unwrap_or_default();
                out.push(Inline::Sym { src: n.get().leaf_text().to_string(), v: c.to_string() });
            }
            SyntaxKind::SmartQuote => out.push(Inline::Quote { double: n.get().leaf_text() == "\"" }),
            SyntaxKind::Strong => out.push(Inline::Strong { c: markup_of(ctx, n) }),
            SyntaxKind::Emph => out.push(Inline::Emph { c: markup_of(ctx, n) }),
            SyntaxKind::Heading => {
                let level = n.get().cast::<ast::Heading>().map_or(1, |h| h.depth().get() as u32);
                out.push(Inline::Heading { level, c: markup_of(ctx, n) });
            }
            SyntaxKind::ListItem => out.push(Inline::ListItem { c: markup_of(ctx, n) }),
            SyntaxKind::EnumItem => {
                let num = n.get().cast::<ast::EnumItem>().and_then(|e| e.number());
                out.push(Inline::EnumItem { n: num, c: markup_of(ctx, n) });
            }
            SyntaxKind::TermItem => {
                let mut parts = n.children().filter(|c| c.kind() == SyntaxKind::Markup);
                let mut take = |ctx: &mut Ctx| match parts.next() {
                    Some(m) => normalize(convert(ctx, &m.children().collect::<Vec<_>>())),
                    None => vec![],
                };
                let term = take(ctx);
                let c = take(ctx);
                out.push(Inline::TermItem { term, c });
            }
            SyntaxKind::Raw => {
                let raw = n.get().cast::<ast::Raw>().unwrap();
                out.push(Inline::Code { v: raw_text(raw), lang: raw.lang().map(|l| l.get().to_string()) });
            }
            SyntaxKind::Equation => {
                let block = n.get().cast::<ast::Equation>().is_some_and(|e| e.block());
                let t = n.get().full_text();
                let v = t.trim_start_matches('$').trim_end_matches('$').trim().to_string();
                out.push(Inline::Math { v, block });
            }
            SyntaxKind::Link => out.push(Inline::Link { v: n.get().leaf_text().to_string() }),
            SyntaxKind::Ref => {
                let target = n.get().cast::<ast::Ref>().map(|r| r.target().to_string()).unwrap_or_default();
                ctx.warn(
                    "ref",
                    format!("`@{target}` is a Typst reference; write `\\@{target}` for the literal text"),
                    n,
                );
                out.push(Inline::Ref { v: target });
            }
            SyntaxKind::Label => ctx.warn("label", "a label only names a scene, as `#scene[...] <name>`".into(), n),
            SyntaxKind::Markup => out.extend(convert(ctx, &n.children().collect::<Vec<_>>())),
            SyntaxKind::FuncCall => ctx.misplaced_or_unknown(n, "inside formatted text"),
            SyntaxKind::LineComment | SyntaxKind::BlockComment | SyntaxKind::Error => {}
            _ if hash => ctx.code_in_words(n),
            _ => {
                // Any other markup leaf keeps its source text, so no word is dropped.
                let t = n.get().full_text();
                if !t.is_empty() {
                    out.push(Inline::Text { v: t.to_string() });
                }
            }
        }
    }
    out
}

/// The text of a raw element: its lines (already dedented by the parser) joined with newlines.
pub(crate) fn raw_text(raw: ast::Raw) -> String {
    raw.lines().map(|l| l.get().as_str()).collect::<Vec<_>>().join("\n")
}

fn is_block(i: &Inline) -> bool {
    matches!(
        i,
        Inline::Br
            | Inline::Par
            | Inline::Heading { .. }
            | Inline::ListItem { .. }
            | Inline::EnumItem { .. }
            | Inline::TermItem { .. }
    )
}

/// Merges adjacent text, collapses source whitespace to one space as Typst does, and trims spaces at the edges and
/// next to breaks and block items; paragraph breaks at the edges go too. Forced line breaks stay: they are written.
fn normalize(v: Vec<Inline>) -> Vec<Inline> {
    let mut merged: Vec<Inline> = vec![];
    for i in v {
        if let (Some(Inline::Text { v: a }), Inline::Text { v: b }) = (merged.last_mut(), &i) {
            a.push_str(b);
            continue;
        }
        merged.push(i);
    }
    for i in merged.iter_mut() {
        if let Inline::Text { v } = i {
            *v = collapse(v);
        }
    }
    let mut out: Vec<Inline> = vec![];
    for k in 0..merged.len() {
        let mut i = merged[k].clone();
        if let Inline::Text { v } = &mut i {
            if out.last().is_none_or(is_block) {
                *v = v.trim_start_matches(' ').to_string();
            }
            if merged.get(k + 1).is_none_or(is_block) {
                *v = v.trim_end_matches(' ').to_string();
            }
            if v.is_empty() {
                continue;
            }
        }
        if i == Inline::Par && out.last().is_none_or(|l| *l == Inline::Par) {
            continue;
        }
        out.push(i);
    }
    while out.last() == Some(&Inline::Par) {
        out.pop();
    }
    out
}

/// Each run of source whitespace becomes one space; a non-breaking space from `~` is not source whitespace.
fn collapse(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut space = false;
    for c in s.chars() {
        if matches!(c, ' ' | '\t' | '\n' | '\r') {
            if !space {
                out.push(' ');
            }
            space = true;
        } else {
            out.push(c);
            space = false;
        }
    }
    out
}

/// Plain text: block items on lines of their own, no list markers.
#[derive(Default)]
struct Plain {
    out: String,
    after_block: bool,
}

impl Plain {
    fn newline(&mut self) {
        if !self.out.is_empty() && !self.out.ends_with('\n') {
            self.out.push('\n');
        }
    }

    fn text(&mut self, s: &str) {
        if self.after_block {
            self.newline();
            self.after_block = false;
        }
        self.out.push_str(s);
    }

    fn block(&mut self, c: &[Inline]) {
        self.newline();
        self.after_block = false;
        self.push(c);
        self.after_block = true;
    }

    fn push(&mut self, v: &[Inline]) {
        for i in v {
            match i {
                Inline::Text { v }
                | Inline::Sym { v, .. }
                | Inline::Code { v, .. }
                | Inline::Math { v, .. }
                | Inline::Link { v } => self.text(v),
                Inline::Ref { v } => self.text(&format!("@{v}")),
                Inline::Quote { double } => self.text(if *double { "\"" } else { "'" }),
                Inline::Br => {
                    self.after_block = false;
                    self.out.push('\n');
                }
                Inline::Par => {
                    self.after_block = false;
                    self.newline();
                    self.out.push('\n');
                }
                Inline::Strong { c } | Inline::Emph { c } => self.push(c),
                Inline::Heading { c, .. } | Inline::ListItem { c } | Inline::EnumItem { c, .. } => self.block(c),
                Inline::TermItem { term, c } => {
                    self.newline();
                    self.after_block = false;
                    self.push(term);
                    self.text(": ");
                    self.push(c);
                    self.after_block = true;
                }
            }
        }
    }
}
