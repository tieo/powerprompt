// Fixed player for model-designed scenes. The model writes a scene's HTML, CSS,
// SVG and JS freely; the player owns two things only:
//   words  every source element is an element of the model's markup carrying the
//          element id; the player fills it with the user's words (and refills it on
//          a text-only edit), so the model never writes them.
//   steps  (contract variant) the player sets data-step on the scene root and fires
//          a `pp-step` event; the model's CSS and JS react. In the free variant the
//          model's own code steps the scene and the player only fills words.
//
// Filled element: .pp-line[data-line] per source line, .pp-w per word,
// .pp-ch[data-n] per letter with --i (letter index in the element) and --n on the
// element (letter count). Code lines stay whole text so indentation survives.
'use strict';
(function (global) {
  const BASE_CSS = `
.pp-stage{position:relative;width:1280px;height:720px;overflow:hidden;background:#0d0f14;color:#e8eaf0;
  font-family:system-ui,"DejaVu Sans",sans-serif}
.pp-line{display:block}
.pp-w{display:inline-block;white-space:nowrap}
.pp-ch{display:inline-block}
[data-pp-kind="code"] .pp-line{white-space:pre}
[data-pp-kind="table"]{display:grid;grid-template-columns:repeat(var(--cols),auto)}
`;

  // Words of an element at a state: plain lines, or {byState: {"0": lines, ...}} for an
  // element whose words change by state (the latest state at or before the one asked for).
  function wordsAt(w, state) {
    if (!w) return [];
    if (Array.isArray(w)) return w;
    const keys = Object.keys(w.byState || {}).map(Number).sort((a, b) => a - b);
    const k = keys.filter((x) => x <= state).pop() ?? keys[0];
    return (w.byState || {})[k] || [];
  }

  function el(tag, attrs) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    return e;
  }

  function fill(node, kind, lines, cols) {
    node.textContent = '';
    node.setAttribute('data-pp-kind', kind);
    // A table's lines are its cells, row by row; --cols carries the column count.
    if (kind === 'table') node.style.setProperty('--cols', cols || 1);
    let n = 0;
    lines.forEach((line, li) => {
      const L = el('span', kind === 'table' ? { class: 'pp-line', 'data-line': li, 'data-row': Math.floor(li / (cols || 1)), 'data-col': li % (cols || 1) } : { class: 'pp-line', 'data-line': li });
      if (kind === 'code') {
        L.textContent = line;
      } else {
        line.split(' ').forEach((w, wi) => {
          if (wi > 0) L.append(document.createTextNode(' '));
          const W = el('span', { class: 'pp-w', 'data-w': wi });
          for (const ch of Array.from(w)) {
            const C = el('span', { class: 'pp-ch', 'data-n': n, style: `--i:${n}` });
            C.textContent = ch;
            W.append(C);
            n++;
          }
          L.append(W);
        });
      }
      node.append(L);
    });
    node.style.setProperty('--n', n);
  }

  // What a render may not carry: external loads and CSS `content` strings, which
  // would put words on screen that the player did not insert.
  function inspect(out) {
    const found = [];
    const all = `${out.css || ''}\n${out.html || ''}`;
    if (/@import|url\(\s*['"]?https?:|<script[^>]*src=/i.test(all)) found.push('external load');
    const re = /content\s*:\s*(['"])((?:(?!\1).)+)\1/g;
    let m;
    while ((m = re.exec(all))) found.push(`css content "${m[2]}"`);
    return found;
  }

  class Player {
    // mode: "contract" (player steps) or "free" (model steps).
    constructor(host, scene, words, out, mode) {
      this.host = host;
      this.scene = scene;
      this.out = out || {};
      this.mode = mode || 'contract';
      this.errors = [];
      this.violations = inspect(this.out);
      this.listeners = { step: [], patch: [] };
      this.step = 0;
      this.count = Math.max(1, this.out.steps | 0 || 1);
      this.words = words;
      this.build(words);
    }

    build(words) {
      const sc = this.scene;
      this.host.textContent = '';
      const base = el('style', { id: 'pp-base' });
      base.textContent = BASE_CSS;
      const css = el('style', { id: 'pp-model' });
      css.textContent = this.out.css || '';
      this.root = el('div', { id: sc.id, class: 'pp-stage', 'data-step': 0, tabindex: 0 });
      this.root.innerHTML = this.out.html || '';
      // Scripts inside markup do not run through innerHTML; the model's code is `js`.
      for (const s of this.root.querySelectorAll('script')) s.remove();
      this.host.append(base, css, this.root);
      this.missing = [];
      for (const e of sc.elements) {
        let node = this.root.querySelector('#' + CSS.escape(e.id));
        if (!node) {
          // A missing element is a contract break; the words still appear, unstyled.
          this.missing.push(e.id);
          node = el('div', { id: e.id, 'data-pp-fallback': '' });
          this.root.append(node);
        }
        fill(node, e.kind, wordsAt(words[e.id], 0), e.columns);
      }
      this.runJs();
    }

    runJs() {
      if (!this.out.js) return;
      const pp = {
        steps: this.count,
        get step() {
          return api.step;
        },
        on: (ev, fn) => (this.listeners[ev] || (this.listeners[ev] = [])).push(fn),
      };
      const api = this;
      // The contract asks for a function body; a whole function expression is accepted too.
      const js = String(this.out.js);
      let fn;
      try {
        fn = new Function('root', 'pp', js);
      } catch (e) {
        try {
          fn = new Function('root', 'pp', `return (${js})(root, pp);`);
        } catch (e2) {
          this.errors.push(String(e && e.message ? e.message : e));
          return;
        }
      }
      try {
        fn(this.root, pp);
      } catch (e) {
        this.errors.push(String(e && e.message ? e.message : e));
      }
    }

    emit(ev, detail) {
      for (const fn of this.listeners[ev] || []) {
        try {
          fn(detail);
        } catch (e) {
          this.errors.push(String(e && e.message ? e.message : e));
        }
      }
      this.root.dispatchEvent(new CustomEvent('pp-' + ev, { detail }));
    }

    apply(k) {
      const from = this.step;
      this.step = k;
      this.root.dataset.step = k;
      this.refillByState(k);
      this.emit('step', { step: k, from });
    }

    go(k) {
      if (this.mode === 'free') return Promise.resolve(false);
      k = Math.max(0, Math.min(this.count - 1, k));
      if (k === this.step) return Promise.resolve(false);
      if (document.startViewTransition && this.out.viewTransition !== false) {
        return document.startViewTransition(() => this.apply(k)).finished.then(
          () => true,
          () => true,
        );
      }
      this.apply(k);
      return Promise.resolve(true);
    }

    next() {
      return this.go(this.step + 1);
    }

    prev() {
      return this.go(this.step - 1);
    }

    // Elements whose words change by state get the words of the state at step k.
    refillByState(k) {
      const nStates = Math.max(1, this.scene.states.length);
      for (const e of this.scene.elements) {
        const w = this.words[e.id];
        if (!w || Array.isArray(w)) continue;
        const node = this.root.querySelector('#' + CSS.escape(e.id));
        const lines = wordsAt(w, Math.min(k, nStates - 1));
        if (node && JSON.stringify(Array.from(node.querySelectorAll('.pp-line')).map((l) => l.textContent)) !== JSON.stringify(lines)) fill(node, e.kind, lines, e.columns);
      }
    }

    // A text-only edit: ids and looks are unchanged, so the stored render stays and
    // only the word elements are refilled.
    patch(words) {
      this.words = words;
      const nStates = Math.max(1, this.scene.states.length);
      for (const e of this.scene.elements) {
        const node = this.root.querySelector('#' + CSS.escape(e.id));
        if (node && words[e.id]) fill(node, e.kind, wordsAt(words[e.id], Math.min(this.step, nStates - 1)), e.columns);
      }
      this.emit('patch', { words });
    }

    bindKeys() {
      if (this.mode === 'free') return;
      document.addEventListener('keydown', (ev) => {
        if (['ArrowRight', ' ', 'PageDown'].includes(ev.key)) {
          ev.preventDefault();
          this.next();
        } else if (['ArrowLeft', 'PageUp'].includes(ev.key)) {
          ev.preventDefault();
          this.prev();
        }
      });
      this.root.addEventListener('click', () => this.next());
    }
  }

  global.PP = { Player, fill, inspect, wordsAt };
})(typeof window !== 'undefined' ? window : globalThis);
