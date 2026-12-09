//! The document model the parser produces. It serialises to the JSON the JavaScript package returns, and reads back
//! from it, so a caller can hand an earlier model in as `prev`.

use serde::{Deserialize, Serialize};

/// Bumped whenever the JSON shape changes incompatibly.
pub const MODEL_VERSION: u32 = 1;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Document {
    pub version: u32,
    /// The file-level look, from `#talk(look: "...")`.
    pub look: Option<String>,
    pub lang: Option<String>,
    pub chapters: Vec<Chapter>,
    pub scenes: Vec<Scene>,
    /// Element labels that occur in more than one scene: one element carried from scene to scene.
    pub carried: Vec<Carried>,
    /// The number the next new unlabeled scene gets (`s<n>`), so an id once given is never given again.
    pub next_scene: u32,
    pub diagnostics: Vec<Diagnostic>,
}

/// `#chapter(look: ...)[...]`: a group of scenes sharing a look.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Chapter {
    /// Its label, or `ch<n>` by position.
    pub id: String,
    pub label: Option<String>,
    pub look: Option<String>,
    pub lang: Option<String>,
    pub range: Range,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Carried {
    pub id: String,
    /// The scenes holding it, in source order.
    pub scenes: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Scene {
    pub id: String,
    /// The Typst label after the scene (`#scene[...] <intro>`), which then is its id.
    pub label: Option<String>,
    pub look: Option<String>,
    pub lang: Option<String>,
    /// Id of the chapter the scene sits in.
    pub chapter: Option<String>,
    /// Number of `#state` calls directly in the scene: one step each.
    pub states: u32,
    /// The scene's words when its body holds no element, only text.
    pub words: Option<Words>,
    /// Every element of the scene in source order (pre-order); nesting is given by `parent`.
    pub elements: Vec<Element>,
    pub range: Range,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Kind {
    /// `#state(look: ...)[...]`: one step of its scene.
    State,
    /// `#span(look: ...)[...]`: words with a look of their own.
    Span,
    /// Words sitting loose next to other elements, without a call of their own.
    Text,
    /// A fenced code block.
    Code,
    /// `#notes[...]`: speaker notes, never shown.
    Notes,
    /// `#table(columns: n, [..], [..])`.
    Table,
    /// One `[...]` of a table.
    Cell,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Element {
    /// Its label, which other scenes and other states of its scene may repeat to carry the element across them, or
    /// `<scene>/<kind><n>`.
    pub id: String,
    pub label: Option<String>,
    pub kind: Kind,
    /// Id of the enclosing element; `None` directly in the scene.
    pub parent: Option<String>,
    /// The 1-based step the element belongs to, `None` when it shows in every step.
    pub state: Option<u32>,
    pub look: Option<String>,
    /// The element's words when its body holds no other element; `None` when empty or split into children.
    pub words: Option<Words>,
    /// Language tag of a code block.
    pub lang: Option<String>,
    /// Column count of a table.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub columns: Option<u32>,
    /// How long a `#state` lasts, in ms, before the player moves on by itself (`after: "2s"`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub after: Option<f64>,
    pub range: Range,
}

/// One unit of on-screen text: the content of one `[...]` (or one run of loose text), never split per text leaf.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Words {
    /// The text as shown, markup syntax removed: line breaks are `\n`, paragraph breaks `\n\n`, shorthands and escapes
    /// resolved; smart quotes stay as typed (`"`, `'`) since their glyph depends on the language.
    pub plain: String,
    pub inline: Vec<Inline>,
}

/// The inline structure of words. Adjacent text and spaces are merged into one `text` node.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "t", rename_all = "camelCase")]
pub enum Inline {
    Text {
        v: String,
    },
    /// A forced line break `\`.
    Br,
    /// A paragraph break (a blank line).
    Par,
    Strong {
        c: Vec<Inline>,
    },
    Emph {
        c: Vec<Inline>,
    },
    Heading {
        level: u32,
        c: Vec<Inline>,
    },
    ListItem {
        c: Vec<Inline>,
    },
    EnumItem {
        n: Option<u64>,
        c: Vec<Inline>,
    },
    TermItem {
        term: Vec<Inline>,
        c: Vec<Inline>,
    },
    /// A smart quote; the player picks the glyph for the language and position.
    Quote {
        double: bool,
    },
    /// A shorthand such as `-` before a digit (minus), `--`, `---`, `...`, `~`.
    Sym {
        src: String,
        v: String,
    },
    /// Inline raw text `` `...` ``.
    Code {
        v: String,
        lang: Option<String>,
    },
    /// An equation `$...$`, as its Typst math source.
    Math {
        v: String,
        block: bool,
    },
    Link {
        v: String,
    },
    /// A reference `@name`.
    Ref {
        v: String,
    },
}

/// A source range: 1-based lines, 1-based columns counted in UTF-16 code units (as JavaScript strings and VS Code
/// count), and the UTF-16 offsets of start and end in the whole file.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Range {
    pub line: u32,
    pub col: u32,
    pub end_line: u32,
    pub end_col: u32,
    pub start: u32,
    pub end: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Severity {
    Error,
    Warning,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Diagnostic {
    pub severity: Severity,
    /// A stable machine name: `syntax`, `unknown-function`, `look-not-string`, `not-a-string`, `not-a-number`, `unknown-argument`,
    /// `misplaced`, `duplicate`, `label`, `outside-scene`, `code`, `ignored`.
    pub code: String,
    pub message: String,
    pub range: Range,
}
