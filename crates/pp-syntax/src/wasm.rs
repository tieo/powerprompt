//! The JavaScript interface: JSON strings in and out; the package's wrapper turns them into plain objects.

use wasm_bindgen::prelude::*;

use crate::model::Document;

/// Parses `src`; `prev` is the JSON of an earlier model of the same file, whose scene ids carry over.
#[wasm_bindgen(js_name = parse)]
pub fn parse_json(src: &str, prev: Option<String>) -> Result<String, JsError> {
    let prev: Option<Document> = match prev {
        Some(p) => {
            Some(serde_json::from_str(&p).map_err(|e| JsError::new(&format!("prev is no powerprompt model: {e}")))?)
        }
        None => None,
    };
    Ok(serde_json::to_string(&crate::parse(src, prev.as_ref()))?)
}

/// Compares two models given as JSON.
#[wasm_bindgen(js_name = diff)]
pub fn diff_json(old: &str, new: &str) -> Result<String, JsError> {
    let old: Document = serde_json::from_str(old)?;
    let new: Document = serde_json::from_str(new)?;
    Ok(serde_json::to_string(&crate::diff(&old, &new))?)
}
