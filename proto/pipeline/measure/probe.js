// In-page measurements of a rendered scene, shared by measure.mjs and the agent's
// render tool. Everything here reads the live DOM after layout and transforms, so it
// measures what is on screen, not what the CSS says.
'use strict';
(function (global) {
  const STAGE = { w: 1280, h: 720 };
  // Crookedness thresholds: per layout line, the spread of letter angles and of
  // letter heights around the best straight baseline. A straight line rotated as
  // a whole has zero spread in both, whatever its angle.
  const CROOKED = { angleSd: 10, heightSd: 0.12, neighbourFrac: 0.6 };

  const root = () => document.querySelector('.pp-stage');
  const stageRect = () => root().getBoundingClientRect();

  function opacityChain(n) {
    let o = 1;
    for (let e = n; e && e.nodeType === 1; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || cs.display === 'none') return 0;
      o *= parseFloat(cs.opacity);
      if (e === root()) break;
    }
    return o;
  }

  function rel(r) {
    const s = stageRect();
    return { x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height };
  }

  // Letter-like units of a word element: .pp-ch, or whole lines for code.
  function units(node) {
    const ch = node.querySelectorAll('.pp-ch');
    return ch.length ? Array.from(ch) : Array.from(node.querySelectorAll('.pp-line')).filter((l) => l.textContent.length);
  }

  function visible(u) {
    const r = u.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5 && opacityChain(u) > 0.08;
  }

  // Is the unit cut by an ancestor that clips, or does it leave the stage?
  function clipped(u) {
    const r = u.getBoundingClientRect();
    const s = stageRect();
    const tol = 1;
    const inside = (a, b) => a.left >= b.left - tol && a.top >= b.top - tol && a.right <= b.right + tol && a.bottom <= b.bottom + tol;
    if (!inside(r, s)) return 'off stage';
    for (let e = u.parentElement; e && e !== root(); e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (/(hidden|clip|scroll|auto)/.test(cs.overflow + cs.overflowX + cs.overflowY) && !inside(r, e.getBoundingClientRect())) return 'clipped by ' + (e.id || e.className || e.tagName);
      if (cs.clipPath && cs.clipPath !== 'none') {
        const cr = e.getBoundingClientRect();
        if (!inside(r, cr)) return 'clip-path of ' + (e.id || e.tagName);
      }
    }
    return null;
  }

  function union(rs) {
    if (!rs.length) return null;
    const x0 = Math.min(...rs.map((r) => r.left));
    const y0 = Math.min(...rs.map((r) => r.top));
    const x1 = Math.max(...rs.map((r) => r.right));
    const y1 = Math.max(...rs.map((r) => r.bottom));
    return rel({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 });
  }

  // Screen points of a letter's bottom-left and bottom-right corners, after every
  // transform on it and its ancestors, read from two zero-size markers inside it.
  function baseline(u) {
    const cs = getComputedStyle(u);
    if (cs.position === 'static') u.style.position = 'relative';
    const mk = (side) => {
      const m = document.createElement('i');
      m.style.cssText = `position:absolute;${side}:0;bottom:0;width:0;height:0;padding:0;margin:0;border:0`;
      u.append(m);
      const r = m.getBoundingClientRect();
      m.remove();
      return [r.left, r.top];
    };
    const a = mk('left');
    const b = mk('right');
    return { a, b, angle: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI };
  }

  const sd = (xs) => {
    const m = xs.reduce((s, x) => s + x, 0) / xs.length;
    return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / xs.length);
  };

  function crooked(id) {
    const node = document.getElementById(id);
    if (!node) return null;
    const ch = Array.from(node.querySelectorAll('.pp-ch')).filter(visible);
    if (ch.length < 3) return { letters: ch.length, pass: false, angleSd: 0, heightSd: 0, neighbourFrac: 0 };
    const fs = parseFloat(getComputedStyle(ch[0]).fontSize) || 16;
    // Group by layout line (offsetTop ignores transforms), so wrapping is not crookedness.
    const groups = new Map();
    for (const c of ch) {
      const line = c.closest('.pp-line');
      const key = (line ? line.dataset.line : '0') + ':' + Math.round(c.offsetTop / (fs * 0.5));
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(c);
    }
    const angles = [];
    const heights = [];
    let pairs = 0;
    let distinct = 0;
    for (const g of groups.values()) {
      if (g.length < 2) continue;
      const bl = g.map(baseline);
      const pts = bl.map((b) => [(b.a[0] + b.b[0]) / 2, (b.a[1] + b.b[1]) / 2]);
      // Total least squares line through the baseline midpoints.
      const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
      const my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      let sxx = 0;
      let syy = 0;
      let sxy = 0;
      for (const [x, y] of pts) {
        sxx += (x - mx) ** 2;
        syy += (y - my) ** 2;
        sxy += (x - mx) * (y - my);
      }
      const th = 0.5 * Math.atan2(2 * sxy, sxx - syy);
      const nx = -Math.sin(th);
      const ny = Math.cos(th);
      const lineAngle = (th * 180) / Math.PI;
      for (const [x, y] of pts) heights.push(((x - mx) * nx + (y - my) * ny) / fs);
      const rel = bl.map((b) => {
        let d = b.angle - lineAngle;
        while (d > 180) d -= 360;
        while (d < -180) d += 360;
        return d;
      });
      angles.push(...rel);
      for (let i = 1; i < rel.length; i++) {
        pairs++;
        if (Math.abs(rel[i] - rel[i - 1]) >= 4 || Math.abs(heights[heights.length - rel.length + i] - heights[heights.length - rel.length + i - 1]) >= 0.06) distinct++;
      }
    }
    const r = {
      letters: ch.length,
      angleSd: angles.length ? sd(angles) : 0,
      heightSd: heights.length ? sd(heights) : 0,
      neighbourFrac: pairs ? distinct / pairs : 0,
      threshold: CROOKED,
    };
    r.pass = r.angleSd >= CROOKED.angleSd && r.heightSd >= CROOKED.heightSd && r.neighbourFrac >= CROOKED.neighbourFrac;
    return r;
  }

  // One step's facts about every word element and the free text on stage.
  function snapshot(scene, words, looks) {
    const out = { elements: {}, clipped: [], overlaps: [], wordsMismatch: [], foreignText: [], visualTexts: [] };
    const boxes = [];
    for (const e of scene.elements) {
      const node = document.getElementById(e.id);
      if (!node) {
        out.elements[e.id] = { missing: true };
        continue;
      }
      const us = units(node);
      const vis = us.filter(visible);
      const lines = Array.from(node.querySelectorAll('.pp-line')).map((l) => l.textContent);
      const want = words[e.id] || [];
      if (JSON.stringify(lines) !== JSON.stringify(want) || node.textContent !== want.join('')) out.wordsMismatch.push(e.id);
      for (const u of vis) {
        const c = clipped(u);
        if (c) out.clipped.push({ id: e.id, unit: u.textContent, why: c });
      }
      const box = union(vis.map((u) => u.getBoundingClientRect()));
      const lineBoxes = Array.from(node.querySelectorAll('.pp-line')).map((l) => {
        const v = units(l).filter(visible);
        const lu = v.length ? v : [l];
        const b = union(lu.map((u) => u.getBoundingClientRect()));
        const hs = v.map((u) => u.getBoundingClientRect().height);
        return { box: b, letterHeight: hs.length ? hs.reduce((a, x) => a + x, 0) / hs.length : 0, fontSize: parseFloat(getComputedStyle(v[0] || l).fontSize) };
      });
      const fsNode = vis[0] || node;
      out.elements[e.id] = {
        visibleFrac: us.length ? vis.length / us.length : 0,
        box,
        lines: lineBoxes,
        fontSize: parseFloat(getComputedStyle(fsNode).fontSize),
        opacity: vis.length ? opacityChain(vis[0]) : 0,
      };
      if (box && vis.length) boxes.push([e.id, vis.map((u) => u.getBoundingClientRect())]);
    }
    // Two elements overlap when letters of one sit on letters of the other.
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        let hit = 0;
        for (const a of boxes[i][1])
          for (const b of boxes[j][1]) {
            const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (w > 2 && h > 2) hit++;
          }
        if (hit) out.overlaps.push([boxes[i][0], boxes[j][0], hit]);
      }
    // Visible text the player did not insert: text nodes and pseudo-element content.
    const wordEls = scene.elements.map((e) => document.getElementById(e.id)).filter(Boolean);
    const inWords = (n) => wordEls.some((w) => w.contains(n));
    const lookText = looks.join(' ').toLowerCase();
    for (const n of root().querySelectorAll('[data-pp-vt]')) delete n.dataset.ppVt;
    const tw = document.createTreeWalker(root(), NodeFilter.SHOW_TEXT);
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      const s = t.textContent.trim();
      if (!s || inWords(t)) continue;
      const p = t.parentElement;
      if (!p || opacityChain(p) < 0.01 || ['STYLE', 'SCRIPT'].includes(p.tagName)) continue;
      const r = p.getBoundingClientRect();
      if (r.width < 1) continue;
      const cs = getComputedStyle(p);
      p.dataset.ppVt = out.visualTexts.length;
      const item = { text: s, fontSize: parseFloat(cs.fontSize), opacity: opacityChain(p), color: cs.color || cs.fill, box: rel(r), allowed: lookText.includes(s.toLowerCase()), sel: `[data-pp-vt="${out.visualTexts.length}"]` };
      out.visualTexts.push(item);
      if (!item.allowed) out.foreignText.push(s);
    }
    for (const n of root().querySelectorAll('*')) {
      for (const pe of ['::before', '::after']) {
        const cs = getComputedStyle(n, pe);
        const m = /^"(.+)"$/.exec(cs.content || '');
        if (!m || cs.display === 'none') continue;
        const s = m[1].trim();
        if (!s) continue;
        n.dataset.ppVt = out.visualTexts.length;
        const item = { text: s, fontSize: parseFloat(cs.fontSize), opacity: opacityChain(n) * parseFloat(cs.opacity), color: cs.color, box: rel(n.getBoundingClientRect()), allowed: lookText.includes(s.toLowerCase()), pseudo: true, sel: `[data-pp-vt="${out.visualTexts.length}"]` };
        out.visualTexts.push(item);
        if (!item.allowed) out.foreignText.push(s);
      }
    }
    out.crooked = {};
    for (const e of scene.elements) if (e.kind !== 'code' && out.elements[e.id] && out.elements[e.id].visibleFrac > 0) out.crooked[e.id] = crooked(e.id);
    out.visual = mainVisual(scene);
    return out;
  }

  // The largest visible SVG or canvas outside the word elements: the scene's drawn shape.
  function mainVisual(scene) {
    const wordEls = scene.elements.map((e) => document.getElementById(e.id)).filter(Boolean);
    let best = null;
    for (const n of root().querySelectorAll('svg, canvas')) {
      if (n.ownerSVGElement || wordEls.some((w) => w.contains(n))) continue;
      if (opacityChain(n) < 0.05) continue;
      const r = n.getBoundingClientRect();
      const a = r.width * r.height;
      if (a > 400 && (!best || a > best.a)) best = { n, a };
    }
    if (!best) return null;
    const n = best.n;
    if (!n.dataset.ppVisual) n.dataset.ppVisual = String(Math.random()).slice(2, 10);
    const box = rel(n.getBoundingClientRect());
    const info = { tag: n.tagName.toLowerCase(), key: n.dataset.ppVisual, box };
    if (n.tagName.toLowerCase() === 'svg') {
      // Small circles count as dots; a filter on them or an ancestor counts as glow.
      const size = Math.max(box.w, box.h);
      const dots = Array.from(n.querySelectorAll('circle, ellipse')).filter((c) => {
        const r = c.getBoundingClientRect();
        return r.width > 1 && r.width < size * 0.12 && opacityChain(c) > 0.1;
      });
      const glowOf = (c) => {
        for (let e = c; e && e !== n.parentElement; e = e.parentElement) {
          const cs = getComputedStyle(e);
          if ((cs.filter && cs.filter !== 'none') || e.getAttribute('filter')) return true;
        }
        return false;
      };
      info.dots = dots.length;
      info.dotsGlow = dots.length ? dots.filter(glowOf).length / dots.length : 0;
      info.intersections = crossings(n);
    }
    return info;
  }

  // Self-crossings of everything stroked in an SVG, sampled in screen space. Segments
  // are bucketed in a 24 px grid so only neighbours are tested, the samples per path
  // shrink as paths multiply, and counting stops at 5000: a map of 600 cables stays a
  // few hundred milliseconds instead of hours.
  function crossings(svg) {
    const geo = Array.from(svg.querySelectorAll('path, polyline, polygon, line')).filter((g) => opacityChain(g) >= 0.05);
    const per = Math.max(8, Math.min(240, Math.floor(20000 / Math.max(1, geo.length))));
    const segs = [];
    for (const g of geo) {
      let L;
      try {
        L = g.getTotalLength();
      } catch (e) {
        continue;
      }
      if (!L) continue;
      const m = g.getScreenCTM();
      const n = Math.min(per, Math.max(8, Math.round(L / 2)));
      let prev = null;
      for (let k = 0; k <= n; k++) {
        const p = g.getPointAtLength((k / n) * L);
        const q = [m.a * p.x + m.c * p.y + m.e, m.b * p.x + m.d * p.y + m.f];
        if (prev) segs.push([prev, q, segs.length]);
        prev = q;
      }
    }
    const cross = (p, q, r, s) => {
      const d = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0]);
      if (Math.abs(d) < 1e-9) return false;
      const t = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / d;
      const u = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d;
      return t > 0.001 && t < 0.999 && u > 0.001 && u < 0.999;
    };
    const C = 24;
    const grid = new Map();
    for (const sg of segs) {
      const [a, b] = sg;
      for (let x = Math.floor(Math.min(a[0], b[0]) / C); x <= Math.floor(Math.max(a[0], b[0]) / C); x++)
        for (let y = Math.floor(Math.min(a[1], b[1]) / C); y <= Math.floor(Math.max(a[1], b[1]) / C); y++) {
          const k = x + ',' + y;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(sg);
        }
    }
    const seen = new Set();
    let c = 0;
    for (const cell of grid.values())
      for (let i = 0; i < cell.length; i++)
        for (let j = i + 1; j < cell.length; j++) {
          const A = cell[i];
          const B = cell[j];
          if (Math.abs(A[2] - B[2]) < 2) continue;
          const key = A[2] < B[2] ? A[2] * 1e7 + B[2] : B[2] * 1e7 + A[2];
          if (seen.has(key)) continue;
          seen.add(key);
          if (cross(A[0], A[1], B[0], B[1]) && ++c >= 5000) return c;
        }
    return c;
  }

  // Waits until every finite animation and transition on the page has ended.
  async function settle(maxMs) {
    const t0 = performance.now();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    while (performance.now() - t0 < (maxMs || 4000)) {
      const running = document.getAnimations().filter((a) => {
        const t = a.effect && a.effect.getComputedTiming();
        return a.playState === 'running' && t && isFinite(t.endTime);
      });
      if (!running.length) break;
      await Promise.race([Promise.all(running.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 300))]);
    }
    if (window.gsap) {
      const busy = () => window.gsap.globalTimeline.getChildren(true, true, false).some((t) => t.isActive() && isFinite(t.totalDuration()) && t.repeat() !== -1);
      while (busy() && performance.now() - t0 < (maxMs || 4000)) await new Promise((r) => setTimeout(r, 100));
    }
    await new Promise((r) => setTimeout(r, 120));
    return performance.now() - t0;
  }

  global.PPProbe = { snapshot, crooked, settle, mainVisual, CROOKED, STAGE };
})(typeof window !== 'undefined' ? window : globalThis);
