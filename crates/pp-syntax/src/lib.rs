//! Parses a powerprompt source (Typst syntax) into chapters, scenes, states, spans, tables, notes and code blocks, each with its look
//! and its words, gives every element an id that survives edits, and tells two versions apart. See README.md.

mod diff;
mod ids;
mod lines;
mod model;
mod parse;
mod words;

#[cfg(target_arch = "wasm32")]
mod wasm;

pub use diff::{diff, Diff, ElementChange, FileChange, SceneChange, Status};
pub use model::{
    Carried, Chapter, Diagnostic, Document, Element, Inline, Kind, Range, Scene, Severity, Words, MODEL_VERSION,
};
pub use parse::parse;
