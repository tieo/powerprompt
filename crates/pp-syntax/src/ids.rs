//! Scene ids. A labeled scene is named by its label. An unlabeled scene is `s<n>`: without an earlier model, `n` is
//! its position; with one, it keeps the id of the scene it matches there, and a scene with no match gets the next
//! number never given before. Matching first pairs scenes that are equal apart from ids and positions (longest
//! common subsequence), then, between those, scenes of equal element shape, then the rest by order. Element ids are
//! the scene id plus a per-kind counter (`s3/sp2`), so they need no matching of their own. A labeled element is
//! named by its label, which other scenes may repeat to carry the element across them.

use std::collections::hash_map::DefaultHasher;
use std::collections::HashSet;
use std::hash::{Hash, Hasher};

use crate::model::{Carried, Document, Element, Scene};

/// Above this many cells the common-subsequence table is skipped and the middle is paired by order.
const MAX_TABLE: usize = 4_000_000;

/// Prefixes of generated ids: scenes, chapters, and the per-kind element counters.
const GENERATED: &[&str] = &["s", "ch", "st", "sp", "t", "c", "n", "tb", "cl"];

/// Whether a name has the form of a generated id (`s3`, `ch2`, `sp1`); such names are refused as labels.
pub(crate) fn is_generated(id: &str) -> bool {
    let digits = id.trim_start_matches(|c: char| c.is_ascii_lowercase());
    let prefix = &id[..id.len() - digits.len()];
    !digits.is_empty() && digits.bytes().all(|b| b.is_ascii_digit()) && GENERATED.contains(&prefix)
}

/// Element labels that occur in more than one scene.
pub(crate) fn carried(scenes: &[Scene]) -> Vec<Carried> {
    let mut out: Vec<Carried> = vec![];
    for s in scenes {
        for l in s.elements.iter().filter_map(|e| e.label.as_ref()) {
            match out.iter_mut().find(|c| &c.id == l) {
                Some(c) if c.scenes.last() == Some(&s.id) => {}
                Some(c) => c.scenes.push(s.id.clone()),
                None => out.push(Carried { id: l.clone(), scenes: vec![s.id.clone()] }),
            }
        }
    }
    out.retain(|c| c.scenes.len() > 1);
    out
}

/// Gives every scene its id and prefixes its element ids with it; returns the next unused scene number.
pub(crate) fn assign(scenes: &mut [Scene], prev: Option<&Document>) -> u32 {
    for s in scenes.iter_mut() {
        if let Some(l) = &s.label {
            s.id = l.clone();
        }
    }
    let unlabeled: Vec<usize> = (0..scenes.len()).filter(|&i| scenes[i].label.is_none()).collect();
    let next = match prev {
        None => {
            for &i in &unlabeled {
                scenes[i].id = format!("s{}", i + 1);
            }
            scenes.len() as u32 + 1
        }
        Some(p) => {
            let old: Vec<&Scene> = p.scenes.iter().filter(|s| s.label.is_none()).collect();
            let new: Vec<&Scene> = unlabeled.iter().map(|&i| &scenes[i]).collect();
            let matched = match_scenes(&old, &new);
            let mut next = p.next_scene.max(1);
            for s in &p.scenes {
                if let Some(n) = s.id.strip_prefix('s').and_then(|n| n.parse::<u32>().ok()) {
                    next = next.max(n.saturating_add(1));
                }
            }
            let mut used: HashSet<String> = HashSet::new();
            let ids: Vec<String> = matched
                .iter()
                .map(|m| match m {
                    Some(o) if is_scene_id(&old[*o].id) && used.insert(old[*o].id.clone()) => old[*o].id.clone(),
                    _ => {
                        let id = format!("s{next}");
                        next += 1;
                        used.insert(id.clone());
                        id
                    }
                })
                .collect();
            for (&i, id) in unlabeled.iter().zip(ids) {
                scenes[i].id = id;
            }
            next
        }
    };
    for s in scenes.iter_mut() {
        let prefix = s.id.clone();
        // Build-time ids of unlabeled elements are local; labeled ones are final already.
        let local: HashSet<String> = s.elements.iter().filter(|e| e.label.is_none()).map(|e| e.id.clone()).collect();
        let full = |id: &str| if local.contains(id) { format!("{prefix}/{id}") } else { id.to_string() };
        for e in s.elements.iter_mut() {
            e.id = full(&e.id);
            e.parent = e.parent.as_deref().map(full);
        }
    }
    next
}

fn is_scene_id(id: &str) -> bool {
    id.strip_prefix('s').is_some_and(|n| !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()))
}

fn local(id: &str) -> &str {
    id.rsplit('/').next().unwrap_or(id)
}

fn hash<T: Hash>(t: T) -> u64 {
    let mut h = DefaultHasher::new();
    t.hash(&mut h);
    h.finish()
}

fn element_key(e: &Element, full: bool) -> u64 {
    let base = (local(&e.id), e.kind, e.parent.as_deref().map(local), e.state);
    if full {
        let words = e.words.as_ref().map(|w| serde_json::to_string(w).unwrap_or_default());
        hash((base, &e.look, words, &e.lang))
    } else {
        hash(base)
    }
}

/// Everything of a scene except its id and where it sits.
fn exact_key(s: &Scene) -> u64 {
    let words = s.words.as_ref().map(|w| serde_json::to_string(w).unwrap_or_default());
    let els: Vec<u64> = s.elements.iter().map(|e| element_key(e, true)).collect();
    hash((&s.look, &s.lang, s.states, words, els))
}

/// The scene's element structure without words and looks.
fn shape_key(s: &Scene) -> u64 {
    let els: Vec<u64> = s.elements.iter().map(|e| element_key(e, false)).collect();
    hash((s.states, s.words.is_some(), els))
}

/// For each new scene, the index of the old scene it continues, if any.
fn match_scenes(old: &[&Scene], new: &[&Scene]) -> Vec<Option<usize>> {
    let oe: Vec<u64> = old.iter().map(|s| exact_key(s)).collect();
    let ne: Vec<u64> = new.iter().map(|s| exact_key(s)).collect();
    let os: Vec<u64> = old.iter().map(|s| shape_key(s)).collect();
    let ns: Vec<u64> = new.iter().map(|s| shape_key(s)).collect();
    let mut out = vec![None; new.len()];
    let exact = lcs(&oe, &ne);
    for_gaps(&exact, old.len(), new.len(), |(oa, ob), (na, nb)| {
        let shape = lcs(&os[oa..ob], &ns[na..nb]);
        for &(o, n) in &shape {
            out[na + n] = Some(oa + o);
        }
        for_gaps(&shape, ob - oa, nb - na, |(xa, xb), (ya, yb)| {
            for (o, n) in (xa..xb).zip(ya..yb) {
                out[na + n] = Some(oa + o);
            }
        });
    });
    for &(o, n) in &exact {
        out[n] = Some(o);
    }
    out
}

/// Calls `f` with each pair of unmatched ranges between consecutive matches (and before the first, after the last).
fn for_gaps(m: &[(usize, usize)], a_len: usize, b_len: usize, mut f: impl FnMut((usize, usize), (usize, usize))) {
    let (mut a, mut b) = (0, 0);
    for &(x, y) in m.iter().chain(std::iter::once(&(a_len, b_len))) {
        if x > a || y > b {
            f((a, x), (b, y));
        }
        a = x + 1;
        b = y + 1;
    }
}

/// Longest common subsequence as index pairs; common prefix and suffix are taken first, so a single edit costs
/// linear time.
fn lcs(a: &[u64], b: &[u64]) -> Vec<(usize, usize)> {
    let pre = a.iter().zip(b).take_while(|(x, y)| x == y).count();
    let suf = a[pre..].iter().rev().zip(b[pre..].iter().rev()).take_while(|(x, y)| x == y).count();
    let (ma, mb) = (&a[pre..a.len() - suf], &b[pre..b.len() - suf]);
    let mut out: Vec<(usize, usize)> = (0..pre).map(|i| (i, i)).collect();
    if !ma.is_empty() && !mb.is_empty() && ma.len() * mb.len() <= MAX_TABLE {
        let w = mb.len() + 1;
        let mut t = vec![0u32; (ma.len() + 1) * w];
        for i in (0..ma.len()).rev() {
            for j in (0..mb.len()).rev() {
                t[i * w + j] =
                    if ma[i] == mb[j] { t[(i + 1) * w + j + 1] + 1 } else { t[(i + 1) * w + j].max(t[i * w + j + 1]) };
            }
        }
        let (mut i, mut j) = (0, 0);
        while i < ma.len() && j < mb.len() {
            if ma[i] == mb[j] {
                out.push((pre + i, pre + j));
                i += 1;
                j += 1;
            } else if t[(i + 1) * w + j] >= t[i * w + j + 1] {
                i += 1;
            } else {
                j += 1;
            }
        }
    }
    out.extend((0..suf).map(|k| (a.len() - suf + k, b.len() - suf + k)));
    out
}
