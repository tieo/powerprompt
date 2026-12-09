// What an edit changed in each scene, from the parsed structure before and after: the
// kinds of change per scene, and whether the scene needs a model (any change beyond its
// words or its position) or only the word swap.
const WORD_ONLY = new Set(['words', 'order']);

export function sceneChanges(before, after) {
  const prev = new Map(before.structure.scenes.map((s, i) => [s.id, { s, i }]));
  const out = {};
  after.structure.scenes.forEach((s, i) => {
    const kinds = [];
    const p = prev.get(s.id);
    if (!p) {
      out[s.id] = { kinds: ['new-scene'], model: true };
      return;
    }
    const a = p.s;
    const c0 = a.context || {};
    const c1 = s.context || {};
    if (c0.talkLook !== c1.talkLook) kinds.push('file-look');
    if (c0.chapterLook !== c1.chapterLook) kinds.push('chapter-look');
    if (c0.lang !== c1.lang) kinds.push('lang');
    if (a.look !== s.look) kinds.push('scene-look');
    if (a.states.length < s.states.length) kinds.push('state-added');
    if (a.states.length > s.states.length) kinds.push('state-removed');
    a.states.forEach((st, k) => s.states[k] && st.look !== s.states[k].look && kinds.push(`state-look:${k}`));
    const ea = new Map(a.elements.map((e) => [e.id, e]));
    const eb = new Map(s.elements.map((e) => [e.id, e]));
    for (const [id, e] of eb) {
      const o = ea.get(id);
      if (!o) kinds.push(`element-added:${id}`);
      else {
        if (o.look !== e.look) kinds.push(`element-look:${id}`);
        if (o.kind !== e.kind || o.state !== e.state) kinds.push(`element-moved:${id}`);
      }
    }
    for (const id of ea.keys()) if (!eb.has(id)) kinds.push(`element-removed:${id}`);
    if (JSON.stringify(before.words[s.id]) !== JSON.stringify(after.words[s.id])) kinds.push('words');
    if (p.i !== i) kinds.push('order');
    out[s.id] = { kinds, model: kinds.some((k) => !WORD_ONLY.has(k.split(':')[0])) };
  });
  for (const id of prev.keys()) if (!after.structure.scenes.some((s) => s.id === id)) out[id] = { kinds: ['removed-scene'], model: false };
  return out;
}
