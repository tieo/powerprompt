// Wraps the raw wasm-bindgen exports, which pass JSON strings, into functions over plain objects.
export function wrap(raw) {
  return {
    parse(src, prev) {
      return JSON.parse(raw.parse(src, prev == null ? undefined : JSON.stringify(prev)));
    },
    diff(oldDoc, newDoc) {
      return JSON.parse(raw.diff(JSON.stringify(oldDoc), JSON.stringify(newDoc)));
    },
  };
}
