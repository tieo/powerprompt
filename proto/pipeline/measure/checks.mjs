// One measurable check per look instruction of the source (proto/pipeline/source.typ).
// Each returns pass true/false, or null when the render gives nothing to measure
// (a canvas has no DOM geometry). Hue ranges are degrees on the HSL wheel.
import { inHue, huePresence } from './pixels.mjs';

const HUE = { gray: null, amber: [25, 52], rose: [315, 12], emerald: [128, 172], green: [85, 165], red: [345, 15] };
const hueIs = (c, name, minChroma = 0.12) => !!c && c.hue != null && c.chroma >= minChroma && inHue(c.hue, ...HUE[name]);
const cx = (b) => b && b.x + b.w / 2;
const cy = (b) => b && b.y + b.h / 2;
// Seen on screen, from pixels that change when the element is hidden: covers every
// way of hiding (display, opacity, clip-path, an overflow parent, colour).
const seen = (st, id) => (st.colours[id] ? st.colours[id].pixels : 0);
const on = (st, id) => seen(st, id) >= 40;
const off = (st, id) => seen(st, id) < 10;
const r1 = (x) => (x == null ? null : Math.round(x * 100) / 100);
const unionBox = (bs) => {
  bs = bs.filter(Boolean);
  if (!bs.length) return null;
  const x0 = Math.min(...bs.map((b) => b.x));
  const y0 = Math.min(...bs.map((b) => b.y));
  return { x: x0, y: y0, w: Math.max(...bs.map((b) => b.x + b.w)) - x0, h: Math.max(...bs.map((b) => b.y + b.h)) - y0 };
};
const grow = (b, p) => b && { x: b.x - p, y: b.y - p, w: b.w + 2 * p, h: b.h + 2 * p };

// state i is shown at step i in the contract; the free variant's own steps are
// matched the same way, in order.
const at = (steps, i) => steps[Math.min(i, steps.length - 1)];

function star(st, hue, points) {
  const s = st.shape;
  if (!s || !s.pixels) return { pass: false, value: 'no shape' };
  const sharp = s.depth < 0.72;
  const n = points ? s.peaks === points : s.peaks >= 4;
  const c = hueIs(s, hue);
  return { pass: sharp && n && c, value: `${s.peaks} points, depth ${r1(s.depth)}, hue ${Math.round(s.hue ?? -1)}` };
}

export function checks(sceneId, steps, shots) {
  const out = [];
  const add = (target, look, part, r) => out.push({ target, look, part, pass: r.pass, value: r.value });
  const last = steps[steps.length - 1];
  if (sceneId === 's1') {
    const L = 'left a morphing SVG, right headline and subtitle';
    const vis = steps.map((s) => s.snap.visual);
    add('scene', L, 'shape on the left', { pass: vis.every((v) => v && cx(v.box) < 640), value: vis.map((v) => (v ? Math.round(cx(v.box)) : '-')).join(' ') });
    const same = vis.every((v) => v && v.key === vis[0].key);
    const changes = steps.slice(1).every((s, i) => s.shape && steps[i].shape && (Math.abs(s.shape.peaks - steps[i].shape.peaks) > 0 || Math.abs((s.shape.hue ?? 0) - (steps[i].shape.hue ?? 0)) > 15 || Math.abs(s.shape.cv - steps[i].shape.cv) > 0.05));
    add('scene', L, 'one shape morphs', { pass: same && changes && steps.length >= 4, value: same ? (changes ? 'same node, changes' : 'same node, static') : 'node swapped' });
    const textRight = steps.every((s) => ['s1-e1', 's1-e2', 's1-e3', 's1-e4', 's1-e5', 's1-e6', 's1-e7', 's1-e8'].filter((id) => on(s, id)).every((id) => s.snap.elements[id].box.x > 560));
    add('scene', L, 'text on the right', { pass: textRight, value: '' });
    // Headline letters at least 1.25x the subtitle's, in each of the three text states.
    const ratios = [['s1-e1', 's1-e2'], ['s1-e3', 's1-e4'], ['s1-e5', 's1-e6']].map(([h, t], i) => {
      const st = at(steps, i);
      const a = st.snap.elements[h];
      const b = st.snap.elements[t];
      return a && b && a.lines[0] && b.lines[0] && on(st, h) && on(st, t) ? a.lines[0].letterHeight / (b.lines[0].letterHeight || 1) : 0;
    });
    add('scene', L, 'headline over subtitle', { pass: ratios.every((r) => r >= 1.25), value: ratios.map(r1).join(' ') });
    const s0 = at(steps, 0).shape;
    add('state 1', 'smooth gray circle', 'round, gray', { pass: !!s0 && s0.cv < 0.06 && s0.chroma < 0.08, value: s0 ? `cv ${r1(s0.cv)}, chroma ${r1(s0.chroma)}` : 'no shape' });
    const s1 = at(steps, 1);
    const st = star(s1, 'amber', 8);
    const v1 = s1.snap.visual;
    const dots = v1 && v1.dots != null ? v1.dots >= 8 && v1.dotsGlow >= 0.5 : null;
    add('state 2', 'sharp 8-pointed amber star with glowing tip dots', 'star', st);
    add('state 2', 'sharp 8-pointed amber star with glowing tip dots', 'glowing tip dots', { pass: dots, value: v1 ? `${v1.dots ?? '?'} dots, ${r1(v1.dotsGlow)} glowing` : 'no shape' });
    const s2 = at(steps, 2);
    const v2 = s2.snap.visual;
    const cross = v2 && v2.intersections != null ? v2.intersections >= 5 : null;
    add('state 3', 'irregular rose criss-cross mess', 'criss-cross', { pass: cross, value: v2 ? `${v2.intersections ?? '?'} crossings` : 'no shape' });
    add('state 3', 'irregular rose criss-cross mess', 'irregular, rose', { pass: !!s2.shape && s2.shape.cv > 0.12 && hueIs(s2.shape, 'rose'), value: s2.shape ? `cv ${r1(s2.shape.cv)}, hue ${Math.round(s2.shape.hue ?? -1)}` : 'no shape' });
    add('state 4', 'sharp emerald star', 'star', star(at(steps, 3), 'emerald', 0));
    for (const [id, hue] of [['s1-e7', 'amber'], ['s1-e8', 'emerald']]) {
      const s = at(steps, 3);
      const e = s.snap.elements[id];
      const pres = e && e.box ? huePresence(shots[steps.indexOf(s)], grow(e.box, 30), ...HUE[hue]) : { pixels: 0 };
      add(id, `${hue} rule`, `${hue} in or at the line`, { pass: on(s, id) && pres.pixels >= 100, value: `${pres.pixels} ${hue} px` });
    }
  }
  if (sceneId === 's2') {
    const L = 'asymmetric 50/50 split, second half appears on click';
    const first = steps[0];
    add('scene', L, 'second half appears on click', { pass: steps.length >= 2 && on(first, 's2-e1') && off(first, 's2-e3') && off(first, 's2-e4') && on(last, 's2-e3') && on(last, 's2-e4'), value: `${steps.length} steps` });
    const A = unionBox(['s2-e1', 's2-e2'].map((id) => last.snap.elements[id]?.box));
    const B = unionBox(['s2-e3', 's2-e4'].map((id) => last.snap.elements[id]?.box));
    const apart = A && B && (Math.min(A.x + A.w, B.x + B.w) <= Math.max(A.x, B.x) || Math.min(A.y + A.h, B.y + B.h) <= Math.max(A.y, B.y));
    const halves = A && B && ((cx(A) - 640) * (cx(B) - 640) < 0 || (cy(A) - 360) * (cy(B) - 360) < 0);
    add('scene', L, '50/50 split', { pass: !!(apart && halves), value: A && B ? `A ${Math.round(cx(A))},${Math.round(cy(A))} B ${Math.round(cx(B))},${Math.round(cy(B))}` : 'missing' });
    const asym = A && B && (Math.abs(cx(A) - 640 + (cx(B) - 640)) > 40 || Math.abs(cy(A) - cy(B)) > 40 || Math.abs(A.w - B.w) > 60);
    add('scene', L, 'asymmetric', { pass: !!asym, value: '' });
    for (const [id, hue] of [['s2-e1', 'green'], ['s2-e3', 'red']]) {
      const e = last.snap.elements[id];
      const c = last.colours[id];
      const lh = e && e.lines[0] ? e.lines[0].letterHeight : 0;
      add(id, `giant ${hue}`, 'giant', { pass: lh >= 150, value: `${Math.round(lh)} px letters` });
      add(id, `giant ${hue}`, hue, { pass: hueIs(c, hue, 0.2), value: c ? `hue ${Math.round(c.hue ?? -1)}` : 'not visible' });
    }
    for (const id of ['s2-e2', 's2-e4']) {
      const c = last.colours[id];
      const ok = c && c.pixels && Math.abs(c.lum - c.bgLum) < 0.5 && c.chroma < 0.3;
      add(id, 'muted', 'low contrast, low colour', { pass: !!ok, value: c && c.pixels ? `contrast ${r1(Math.abs(c.lum - c.bgLum))}, chroma ${r1(c.chroma)}` : 'not visible' });
    }
  }
  if (sceneId === 's3') {
    const L = 'code left, faint watermark 01, line 2 highlighted';
    const code = steps[0].snap.elements['s3-e1'];
    add('scene', L, 'code left', { pass: !!code?.box && cx(code.box) < 640, value: code?.box ? `centre x ${Math.round(cx(code.box))}` : 'missing' });
    // Faint: low opacity, or drawn close to what lies behind it.
    const wm = steps.map((s) => {
      const i = s.snap.visualTexts.findIndex((t) => t.text.replace(/\s/g, '') === '01');
      if (i < 0) return null;
      const c = s.textColours && s.textColours[i];
      const contrast = c && c.pixels ? Math.abs(c.lum - c.bgLum) : null;
      return { ...s.snap.visualTexts[i], contrast };
    });
    const w = wm.find(Boolean);
    const faint = (x) => x && x.fontSize >= 100 && (x.opacity <= 0.35 || (x.contrast != null && x.contrast <= 0.12));
    add('scene', L, 'faint watermark 01', { pass: wm.every(faint), value: w ? `${Math.round(w.fontSize)} px, opacity ${r1(w.opacity)}, contrast ${r1(w.contrast)}` : 'no 01 on stage' });
    const lb = steps[0].lineBg;
    let hl = { pass: false, value: 'no line data' };
    if (lb && lb.length >= 3 && lb.every(Boolean)) {
      const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      const v = Math.min(d(lb[1], lb[0]), d(lb[1], lb[2]));
      hl = { pass: v >= 12 && d(lb[0], lb[2]) < v / 2, value: `line 2 differs by ${Math.round(v)}` };
    }
    add('scene', L, 'line 2 highlighted', hl);
    const c = last.colours['s3-e2'];
    add('s3-e2', 'green badge, appears on click', 'appears on click', { pass: steps.length >= 2 && off(steps[0], 's3-e2') && on(last, 's3-e2'), value: `${steps.length} steps` });
    add('s3-e2', 'green badge, appears on click', 'green badge', { pass: !!c && hueIs(c, 'green') && c.frac > 0.45, value: c ? `hue ${Math.round(c.hue ?? -1)}, filled ${Math.round((c.frac || 0) * 100)} %` : 'not visible' });
  }
  if (sceneId === 's4') {
    const e = steps[0].snap.elements['s4-e1'];
    const d = e?.box ? Math.hypot(cx(e.box) - 640, cy(e.box) - 360) : null;
    add('scene', 'centered', 'centred', { pass: d != null && d < 64, value: d == null ? 'missing' : `${Math.round(d)} px off centre` });
    const k = steps[0].snap.crooked['s4-e1'];
    add('s4-e1', 'super absurdly crooked and jagged, every letter at its own angle and height', 'crooked per letter', {
      pass: !!k?.pass,
      value: k ? `angle sd ${r1(k.angleSd)}°, height sd ${r1(k.heightSd)} em, ${Math.round(k.neighbourFrac * 100)} % distinct` : 'missing',
    });
  }
  return out;
}

// Text that is only a number (digits, separators, a sign, a short unit) is a value the
// render draws (a live counter, axis ticks, a countdown), not the author's words.
export const isDrawnNumber = (t) => /^[+\-−–]?[\d\s.,:·']+\s?[a-zµ%]{0,3}$/i.test(String(t).trim());

// Contract checks every render must pass whatever its looks.
export function contract(res, scene) {
  const minSteps = Math.max(1, scene.states.length, /on click/.test([scene.look, ...scene.elements.map((e) => e.look)].join(' ')) ? 2 : 1);
  const clipped = res.steps.reduce((a, s) => a + s.snap.clipped.length, 0);
  const mism = new Set(res.steps.flatMap((s) => s.snap.wordsMismatch));
  const foreign = [...new Set(res.steps.flatMap((s) => s.snap.foreignText))].filter((t) => !isDrawnNumber(t));
  const overlaps = res.steps.reduce((a, s) => a + s.snap.overlaps.length, 0);
  const lat = res.latency.filter((x) => x != null);
  return {
    steps: res.steps.length,
    minSteps,
    stepping: res.steps.length >= minSteps && (res.steps.length < 2 || (res.back && res.back.frac < 0.02)),
    latencyMs: lat.length ? Math.max(...lat) : null,
    clipped,
    overlaps,
    wordsExact: mism.size === 0 && !(res.player.missing || []).length,
    missing: res.player.missing || [],
    foreign,
    violations: res.player.violations,
    errors: [...new Set([...(res.player.errorsAfter || []), ...res.errors])],
    patch: res.patch ? { ok: res.patch.ok, ms: res.patch.ms, errors: res.patch.errors.length, clippedAfter: res.patch.per.reduce((a, p) => a + p.clipped, 0) } : null,
  };
}
