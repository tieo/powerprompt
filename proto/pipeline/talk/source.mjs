// Edits on a talk's Typst source text, as listed in a bench edit script: find and
// replace, a state added after a marker, a scene inserted, moved or removed. Scene
// boundaries come from a scan that skips strings, code blocks and escapes, so a bracket
// inside a look or a code sample never ends a scene.

// Each scene block: its label, and the source range from the start of its line through
// its label and line end.
export function sceneBlocks(src) {
  const out = [];
  let i = 0;
  const skipRaw = (j) => {
    const e = src.indexOf('```', j + 3);
    return e < 0 ? src.length : e + 3;
  };
  while (i < src.length) {
    if (src.startsWith('```', i)) {
      i = skipRaw(i);
      continue;
    }
    if (!src.startsWith('#scene', i) || /\w/.test(src[i + 6] || '')) {
      i++;
      continue;
    }
    const lineStart = src.lastIndexOf('\n', i) + 1;
    let j = i + 6;
    if (src[j] === '(') {
      let depth = 0;
      for (; j < src.length; j++) {
        const c = src[j];
        if (c === '"') {
          j++;
          while (j < src.length && src[j] !== '"') j += src[j] === '\\' ? 2 : 1;
        } else if (c === '(') depth++;
        else if (c === ')' && --depth === 0) {
          j++;
          break;
        }
      }
    }
    while (/\s/.test(src[j])) j++;
    if (src[j] !== '[') throw new Error(`scene at ${i} has no body`);
    let depth = 0;
    let paren = 0;
    for (; j < src.length; j++) {
      const c = src[j];
      if (src.startsWith('```', j)) {
        j = skipRaw(j) - 1;
      } else if (c === '\\') j++;
      else if (paren > 0 && c === '"') {
        j++;
        while (j < src.length && src[j] !== '"') j += src[j] === '\\' ? 2 : 1;
      } else if (c === '(' && depth > 0 && /\w/.test(src[j - 1] || '')) paren++;
      else if (c === ')' && paren > 0) paren--;
      else if (c === '[') depth++;
      else if (c === ']' && --depth === 0) {
        j++;
        break;
      }
    }
    const m = /^\s*<([\w-]+)>/.exec(src.slice(j));
    let end = j;
    let label = null;
    if (m) {
      label = m[1];
      end = j + m[0].length;
    }
    if (src[end] === '\n') end++;
    out.push({ label, start: lineStart, end });
    i = end;
  }
  return out;
}

function once(src, find) {
  const a = src.indexOf(find);
  if (a < 0 || src.indexOf(find, a + 1) >= 0) throw new Error(`"${find.slice(0, 40)}" must occur exactly once`);
  return a;
}

const block = (src, label) => {
  const b = sceneBlocks(src).find((x) => x.label === label);
  if (!b) throw new Error(`no scene <${label}>`);
  return b;
};

// One edit of a bench edit script on the source; translation is done by the caller.
export function applyEdit(src, e) {
  if (e.find != null) {
    const a = once(src, e.find);
    return src.slice(0, a) + e.replace + src.slice(a + e.find.length);
  }
  if (e.kind === 'add-state') {
    const a = once(src, e.after) + e.after.length;
    return src.slice(0, a) + '\n' + e.source + src.slice(a);
  }
  if (e.kind === 'insert-scene') {
    const b = block(src, e.after);
    return src.slice(0, b.end) + '\n' + e.source + '\n' + src.slice(b.end);
  }
  if (e.kind === 'remove-scene') {
    const b = block(src, e.scene);
    return src.slice(0, b.start) + src.slice(b.end);
  }
  if (e.kind === 'move-scene') {
    const b = block(src, e.scene);
    const text = src.slice(b.start, b.end);
    const rest = src.slice(0, b.start) + src.slice(b.end);
    const t = block(rest, e.after);
    return rest.slice(0, t.end) + '\n' + text + rest.slice(t.end);
  }
  throw new Error(`edit ${e.n}: kind ${e.kind} needs the caller`);
}
