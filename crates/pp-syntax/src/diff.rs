//! What changed between two models of the same file, per scene and element, so a caller knows which scenes need a
//! model call: changed words and languages never do; a changed look or structure does, for the scene it belongs to,
//! and a changed chapter or file look does for every scene under it.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::model::{Document, Element, Scene};

/// The look of the chapter a scene sits in.
fn chapter_look<'a>(doc: &'a Document, s: &Scene) -> Option<&'a str> {
    let id = s.chapter.as_deref()?;
    doc.chapters.iter().find(|c| c.id == id)?.look.as_deref()
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Diff {
    /// Whether any scene needs a model call, i.e. `regenerate` is not empty.
    pub needs_model: bool,
    /// The scenes a model call is needed for, in their new order.
    pub regenerate: Vec<String>,
    pub file: FileChange,
    /// Only scenes with a change, new ones in their new order, removed ones after them.
    pub scenes: Vec<SceneChange>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct FileChange {
    pub look: bool,
    pub lang: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Status {
    Added,
    Removed,
    Changed,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct SceneChange {
    pub id: String,
    pub status: Status,
    /// The scene's own words (a scene that holds only text).
    pub words: bool,
    /// The scene's own look.
    pub look: bool,
    /// The scene's language; the player handles it without a model.
    pub lang: bool,
    /// The look around the scene changed: its chapter's look, the chapter it sits in, or the file's look.
    pub context: bool,
    /// Elements added, removed, moved, or changed in kind, nesting or step; the scene's step count.
    pub structure: bool,
    /// Only elements with a change.
    pub elements: Vec<ElementChange>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ElementChange {
    pub id: String,
    pub status: Status,
    pub words: bool,
    pub look: bool,
    /// Kind, parent, step, code language or table columns changed, or the element was added or removed.
    pub structure: bool,
    /// A state's `after:` duration changed; the player runs it, so it needs no model.
    pub after: bool,
}

fn element_change(id: &str, status: Status) -> ElementChange {
    ElementChange { id: id.into(), status, words: false, look: false, structure: true, after: false }
}

fn whole(s: &Scene, status: Status) -> SceneChange {
    SceneChange {
        id: s.id.clone(),
        status,
        words: s.words.is_some(),
        look: s.look.is_some(),
        lang: s.lang.is_some(),
        context: false,
        structure: true,
        elements: s.elements.iter().map(|e| element_change(&e.id, status)).collect(),
    }
}

fn compare_scene(a: &Scene, b: &Scene, context: bool) -> Option<SceneChange> {
    // A label may name one element in several states of a scene, so an element is its id in its step.
    let key = |e: &Element| (e.id.clone(), e.state);
    let old: HashMap<(String, Option<u32>), &Element> = a.elements.iter().map(|e| (key(e), e)).collect();
    let mut elements = vec![];
    for e in &b.elements {
        match old.get(&key(e)) {
            None => elements.push(element_change(&e.id, Status::Added)),
            Some(o) => {
                let c = ElementChange {
                    id: e.id.clone(),
                    status: Status::Changed,
                    words: o.words != e.words,
                    look: o.look != e.look,
                    structure: o.kind != e.kind
                        || o.parent != e.parent
                        || o.state != e.state
                        || o.lang != e.lang
                        || o.columns != e.columns,
                    after: o.after != e.after,
                };
                if c.words || c.look || c.structure || c.after {
                    elements.push(c);
                }
            }
        }
    }
    let new: HashMap<(String, Option<u32>), ()> = b.elements.iter().map(|e| (key(e), ())).collect();
    for e in &a.elements {
        if !new.contains_key(&key(e)) {
            elements.push(element_change(&e.id, Status::Removed));
        }
    }
    let order = a.elements.iter().map(|e| &e.id).ne(b.elements.iter().map(|e| &e.id));
    let c = SceneChange {
        id: b.id.clone(),
        status: Status::Changed,
        words: a.words != b.words,
        look: a.look != b.look,
        lang: a.lang != b.lang,
        context,
        structure: order || a.states != b.states || elements.iter().any(|e| e.structure),
        elements,
    };
    (c.words || c.look || c.lang || c.context || c.structure || !c.elements.is_empty()).then_some(c)
}

pub fn diff(old: &Document, new: &Document) -> Diff {
    let file = FileChange { look: old.look != new.look, lang: old.lang != new.lang };
    let before: HashMap<&str, &Scene> = old.scenes.iter().map(|s| (s.id.as_str(), s)).collect();
    let after: HashMap<&str, &Scene> = new.scenes.iter().map(|s| (s.id.as_str(), s)).collect();
    let mut scenes = vec![];
    for s in &new.scenes {
        match before.get(s.id.as_str()) {
            None => scenes.push(whole(s, Status::Added)),
            Some(o) => {
                let context = file.look || chapter_look(old, o) != chapter_look(new, s);
                scenes.extend(compare_scene(o, s, context))
            }
        }
    }
    for s in &old.scenes {
        if !after.contains_key(s.id.as_str()) {
            scenes.push(whole(s, Status::Removed));
        }
    }
    let regenerate: Vec<String> = scenes
        .iter()
        .filter(|s| match s.status {
            Status::Added => true,
            Status::Removed => false,
            Status::Changed => s.look || s.context || s.structure || s.elements.iter().any(|e| e.look || e.structure),
        })
        .map(|s| s.id.clone())
        .collect();
    Diff { needs_model: !regenerate.is_empty(), regenerate, file, scenes }
}
