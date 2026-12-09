// Builds pick.html: per scene, every generated render side by side, each live and
// steppable, shown blind (letters, shuffled) until revealed. The viewer picks the best
// per scene; picks stay in localStorage and export as JSON, to compare with the judge.
//   node pick.mjs
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');
const src = JSON.parse(read('data/source.json'));
const icon = (n) => read(`node_modules/lucide-static/icons/${n}.svg`).replace(/<!--.*?-->\s*/s, '').replace(/\s+/g, ' ').replace('width="24" height="24"', 'width="18" height="18" aria-hidden="true"');

const items = [];
const rd = join(root, 'runs');
for (const v of existsSync(rd) ? readdirSync(rd) : [])
  for (const m of readdirSync(join(rd, v)))
    for (const f of readdirSync(join(rd, v, m)).filter((f) => f.endsWith('.json'))) {
      const r = JSON.parse(readFileSync(join(rd, v, m, f), 'utf8'));
      if (!r.out) continue;
      items.push({ key: `${v}/${m}/${f.replace('.json', '')}`, scene: r.scene, variant: v, model: m.replace(/^claude-/, '').replace(/-5-5$/, ''), rep: r.rep || 1, mode: v === 'c-free' ? 'free' : 'contract', out: r.out });
    }
// Blind order: a stable shuffle by hash, so a reload keeps the letters.
const h = (s) => createHash('sha1').update(s).digest('hex');
const scenes = src.structure.scenes.map((sc) => ({
  id: sc.id,
  looks: [sc.look, ...sc.states.map((s, i) => s.look && `${i + 1}: ${s.look}`), ...sc.elements.map((e) => e.look && `${e.id.replace(/^s\d-/, '')}: ${e.look}`)].filter(Boolean),
  states: sc.states.length || 1,
  items: items
    .filter((i) => i.scene === sc.id)
    .sort((a, b) => (h(a.key) < h(b.key) ? -1 : 1))
    .map((i, k) => ({ ...i, label: String.fromCharCode(65 + k) })),
}));

const libs = {
  runtime: read('player/runtime.js'),
  gsap: read('node_modules/gsap/dist/gsap.min.js') + '\n;' + read('node_modules/gsap/dist/Flip.min.js') + '\n;window.gsap.registerPlugin(window.Flip);',
  flubber: read('node_modules/flubber/build/flubber.min.js'),
};
const json = (x) => JSON.stringify(x).replace(/</g, '\\u003c');

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Scene Picks</title>
<style>
:root{--bg:#f4f5f7;--card:#fff;--ink:#14171c;--mut:#5f6878;--line:#dde1e7;--acc:#2f5bea;--acc-ink:#fff;--ok:#178a4c;color-scheme:light}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#0e1014;--card:#171a20;--ink:#e7e9ee;--mut:#8f97a8;--line:#272c35;--acc:#7b96ff;--acc-ink:#0e1014;--ok:#3fcf86;color-scheme:dark}}
:root[data-theme=dark]{--bg:#0e1014;--card:#171a20;--ink:#e7e9ee;--mut:#8f97a8;--line:#272c35;--acc:#7b96ff;--acc-ink:#0e1014;--ok:#3fcf86;color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.4 system-ui,sans-serif;padding:0 clamp(16px,3vw,40px) 64px}
header{position:sticky;top:env(safe-area-inset-top,0px);z-index:5;background:var(--bg);display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:12px 0;border-bottom:1px solid var(--line)}
header h1{font-size:17px;margin:0 auto 0 0}
.prog{display:flex;gap:4px}.prog i{width:22px;height:6px;border-radius:3px;background:var(--line)}.prog i.done{background:var(--ok)}
button{font:inherit;color:inherit;background:var(--card);border:1px solid var(--line);border-radius:8px;min-height:36px;min-width:36px;padding:0 10px;display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer}
button:hover{border-color:var(--mut)}button:focus-visible,.tile:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
button[aria-pressed=true]{background:var(--acc);color:var(--acc-ink);border-color:var(--acc)}
section{margin-top:24px}
section>h2{font-size:15px;margin:0 0 6px;display:flex;gap:8px;align-items:center}
.looks{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}.looks span{border:1px solid var(--line);background:var(--card);border-radius:6px;padding:2px 8px;font-size:12px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,360px),1fr));gap:12px}
.tile{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:8px;display:flex;flex-direction:column;gap:8px}
.tile.picked{border-color:var(--acc);box-shadow:0 0 0 2px var(--acc)}
.screen{position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;border-radius:8px;background:#000}
.screen iframe{position:absolute;left:0;top:0;width:1280px;height:720px;border:0;transform-origin:0 0;transform:scale(var(--s,0.25))}
.bar{display:flex;align-items:center;gap:6px}
.lbl{font-weight:700;font-size:15px;min-width:22px}
.who{font-size:12px;color:var(--mut);overflow-wrap:anywhere}
.bar button{flex-shrink:0}.dots{min-width:0}
.dots{display:flex;gap:4px;margin:0 auto}.dots i{width:8px;height:8px;border-radius:50%;background:var(--line)}.dots i.on{background:var(--ink)}
.dots .unk{font-size:11px;color:var(--mut)}
dialog{border:0;padding:0;background:transparent;max-width:none;max-height:none;width:100vw;height:100dvh}
dialog::backdrop{background:#000d}
.big{position:absolute;inset:0;display:flex;flex-direction:column;gap:10px;padding:max(16px,env(safe-area-inset-top,0px)) 16px max(16px,env(safe-area-inset-bottom,0px))}
.big .screen{flex:1;aspect-ratio:auto;background:transparent}
.big .screen iframe{left:50%;top:50%;translate:-50% -50%;transform-origin:center}
.big .bar{justify-content:center;color:#fff}.big .bar button{background:#1d2129;color:#fff;border-color:#333}
#exp textarea{width:100%;min-height:160px;font:12px ui-monospace,monospace;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:8px}
#exp{margin-top:32px}
.empty{color:var(--mut);padding:24px;text-align:center;border:1px dashed var(--line);border-radius:12px}
</style></head><body>
<header>
  <h1>Scene picks</h1>
  <div class="prog" id="prog" aria-label="scenes picked"></div>
  <button id="reveal" aria-pressed="false" title="Show which variant and model made each render">${icon('eye')}<span>Reveal</span></button>
  <button id="toExport" title="Jump to the export of your picks">${icon('copy')}<span>Export</span></button>
</header>
<main id="main"></main>
<section id="exp"><h2>Picks</h2><textarea id="out" readonly aria-label="picks as JSON"></textarea>
<div class="bar" style="margin-top:8px"><button id="copy" title="Copy the picks as JSON">${icon('copy')}<span>Copy</span></button><button id="clear" title="Remove all picks">${icon('rotate-ccw')}<span>Clear picks</span></button></div></section>
<dialog id="dlg" aria-label="enlarged render"><div class="big"><div class="screen" id="bigScreen"></div>
<div class="bar"><button data-act="prev" title="Previous step">${icon('chevron-left')}</button><div class="dots" id="bigDots"></div><button data-act="next" title="Next step" autofocus>${icon('chevron-right')}</button><button data-act="pick" title="Pick this render as the best of its scene">${icon('check')}<span>Pick</span></button><button data-act="close" title="Close">${icon('x')}</button></div></div></dialog>
<script type="application/json" id="data">${json({ scenes, src: { scenes: src.structure.scenes, words: src.words } })}</script>
<script type="application/json" id="libs">${json(libs)}</script>
<script>
'use strict';
const D = JSON.parse(document.getElementById('data').textContent);
const L = JSON.parse(document.getElementById('libs').textContent);
const KEY = 'pp-picks-v1';
let picks = {};
try { picks = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { picks = {}; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(picks)); } catch (e) {} render(); };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ICON = { check: ${json(icon('check'))}, left: ${json(icon('chevron-left'))}, right: ${json(icon('chevron-right'))}, max: ${json(icon('maximize-2'))} };

// The render's page, built here from shared library text, runs in a sandboxed frame
// with an opaque origin (its own process) and talks to this page only by postMessage.
function srcdoc(item, frameId) {
  const sc = D.src.scenes.find((s) => s.id === item.scene);
  const libs = (item.out.libs || []).filter((l) => L[l]).map((l) => '<scr' + 'ipt>' + L[l] + '</scr' + 'ipt>').join('');
  const data = JSON.stringify({ scene: sc, words: D.src.words, out: item.out, mode: item.mode, id: frameId }).replace(/</g, '\\\\u003c');
  return '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#000;overflow:hidden}</style><scr' + 'ipt>' + L.runtime + '</scr' + 'ipt>' + libs + '</head><body><div id="host"></div><scr' + 'ipt>' +
    'const D=' + data + ';const p=new PP.Player(document.getElementById("host"),D.scene,D.words,D.out,D.mode);p.bindKeys();' +
    'const tell=()=>parent.postMessage({t:"state",id:D.id,step:D.mode==="free"?null:p.step,count:D.mode==="free"?null:p.count},"*");' +
    'p.root.addEventListener("pp-step",tell);tell();' +
    'addEventListener("keydown",(e)=>{if(e.key==="Escape")parent.postMessage({t:"esc",id:D.id},"*")});' +
    'addEventListener("message",(e)=>{const m=e.data||{};if(D.mode==="free"){document.dispatchEvent(new KeyboardEvent("keydown",{key:m.t==="prev"?"ArrowLeft":"ArrowRight",bubbles:true}));return}if(m.t==="next")p.next();if(m.t==="prev")p.prev();if(m.t==="go")p.go(m.k)});' +
    '</scr' + 'ipt></body></html>';
}

const frames = new Map(); // frame id -> {iframe, dots}
function frame(item, frameId, dots) {
  const f = document.createElement('iframe');
  f.setAttribute('sandbox', 'allow-scripts');
  f.setAttribute('title', 'render ' + item.label);
  f.setAttribute('loading', 'lazy');
  f.srcdoc = srcdoc(item, frameId);
  frames.set(frameId, { iframe: f, dots });
  return f;
}
function drawDots(el, step, count) {
  if (step == null) { el.innerHTML = '<span class="unk" title="This render steps itself; its step is not reported">step unknown</span>'; return; }
  el.innerHTML = Array.from({ length: count }, (_, k) => '<i class="' + (k === step ? 'on' : '') + '"></i>').join('');
  el.title = 'step ' + (step + 1) + ' of ' + count;
}
addEventListener('message', (e) => {
  const m = e.data || {};
  // Esc pressed while a frame has focus still closes the large view.
  if (m.t === 'esc' && bigCur && dlg.open) { dlg.close(); return; }
  if (m.t !== 'state') return;
  const fr = frames.get(m.id);
  if (fr && e.source === fr.iframe.contentWindow) drawDots(fr.dots, m.step, m.count);
});
const send = (id, msg) => { const fr = frames.get(id); if (fr) fr.iframe.contentWindow.postMessage(msg, '*'); };

// Each frame is drawn at 1280x720 and scaled to its box; the box width comes from
// the grid, never from the frame's content.
const ro = new ResizeObserver((es) => { for (const e of es) e.target.style.setProperty('--s', e.contentRect.width / 1280); });
const roBig = new ResizeObserver((es) => { for (const e of es) e.target.style.setProperty('--s', Math.min(e.contentRect.width / 1280, e.contentRect.height / 720)); });

let revealed = false;
function render() {
  document.getElementById('prog').innerHTML = D.scenes.map((s) => '<i class="' + (picks[s.id] ? 'done' : '') + '" title="' + s.id + (picks[s.id] ? ': picked ' + picks[s.id].label : ': not picked yet') + '"></i>').join('');
  for (const t of document.querySelectorAll('.tile')) {
    const on = picks[t.dataset.scene] && picks[t.dataset.scene].key === t.dataset.key;
    t.classList.toggle('picked', !!on);
    const b = t.querySelector('[data-act=pick]');
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.title = on ? 'Picked as the best of ' + t.dataset.scene + '; click to unpick' : 'Pick this render as the best of ' + t.dataset.scene;
    t.querySelector('.who').hidden = !revealed;
  }
  const out = {};
  for (const s of D.scenes) if (picks[s.id]) out[s.id] = picks[s.id];
  document.getElementById('out').value = JSON.stringify({ picked: new Date().toISOString().slice(0, 10), picks: out }, null, 1);
}
function pick(scene, item) {
  if (picks[scene] && picks[scene].key === item.key) delete picks[scene];
  else picks[scene] = { label: item.label, key: item.key };
  save();
}

const main = document.getElementById('main');
for (const sc of D.scenes) {
  const s = document.createElement('section');
  s.innerHTML = '<h2>' + sc.id + '</h2><div class="looks">' + sc.looks.map((l) => '<span>' + esc(l) + '</span>').join('') + '</div>';
  const g = document.createElement('div');
  g.className = 'grid';
  if (!sc.items.length) g.innerHTML = '<div class="empty">no renders for this scene yet</div>';
  for (const it of sc.items) {
    const id = sc.id + ':' + it.label;
    const t = document.createElement('div');
    t.className = 'tile';
    t.tabIndex = 0;
    t.dataset.scene = sc.id;
    t.dataset.key = it.key;
    t.setAttribute('aria-label', 'render ' + it.label + ' of ' + sc.id);
    t.innerHTML = '<div class="screen"></div><div class="who" hidden>' + esc(it.variant + ' · ' + it.model + ' · run ' + it.rep) + '</div><div class="bar"><span class="lbl">' + it.label + '</span>' +
      '<button data-act="prev" title="Previous step">' + ICON.left + '</button><div class="dots"></div><button data-act="next" title="Next step">' + ICON.right + '</button>' +
      '<button data-act="max" title="Open large">' + ICON.max + '</button><button data-act="pick" aria-pressed="false">' + ICON.check + '<span>Pick</span></button></div>';
    const screen = t.querySelector('.screen');
    screen.append(frame(it, id, t.querySelector('.dots')));
    ro.observe(screen);
    t.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const a = b.dataset.act;
      if (a === 'prev' || a === 'next') send(id, { t: a });
      if (a === 'pick') pick(sc.id, it);
      if (a === 'max') openBig(sc, it);
    });
    t.addEventListener('keydown', (e) => {
      if (e.target !== t) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); send(id, { t: 'next' }); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); send(id, { t: 'prev' }); }
      if (e.key === 'Enter') { e.preventDefault(); pick(sc.id, it); }
      if (e.key === 'f') { e.preventDefault(); openBig(sc, it); }
    });
    g.append(t);
  }
  s.append(g);
  main.append(s);
}

const dlg = document.getElementById('dlg');
let bigCur = null;
function openBig(sc, it) {
  const box = document.getElementById('bigScreen');
  box.textContent = '';
  bigCur = { sc, it, id: 'big:' + sc.id + ':' + it.label };
  box.append(frame(it, bigCur.id, document.getElementById('bigDots')));
  roBig.observe(box);
  dlg.showModal();
}
dlg.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || !bigCur) return;
  const a = b.dataset.act;
  if (a === 'prev' || a === 'next') send(bigCur.id, { t: a });
  if (a === 'pick') { pick(bigCur.sc.id, bigCur.it); dlg.close(); }
  if (a === 'close') dlg.close();
});
dlg.addEventListener('keydown', (e) => {
  if (!bigCur) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); send(bigCur.id, { t: 'next' }); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); send(bigCur.id, { t: 'prev' }); }
});
dlg.addEventListener('close', () => { if (bigCur) frames.delete(bigCur.id); document.getElementById('bigScreen').textContent = ''; bigCur = null; });

document.getElementById('reveal').addEventListener('click', (e) => {
  revealed = !revealed;
  const b = e.currentTarget;
  b.setAttribute('aria-pressed', String(revealed));
  b.innerHTML = (revealed ? ${json(icon('eye-off'))} + '<span>Hide</span>' : ${json(icon('eye'))} + '<span>Reveal</span>');
  b.title = revealed ? 'Hide which variant and model made each render' : 'Show which variant and model made each render';
  render();
});
document.getElementById('toExport').addEventListener('click', () => document.getElementById('exp').scrollIntoView({ behavior: 'smooth' }));
document.getElementById('copy').addEventListener('click', async (e) => {
  const b = e.currentTarget, ta = document.getElementById('out');
  try { await navigator.clipboard.writeText(ta.value); b.querySelector('span').textContent = 'Copied'; }
  catch (err) { ta.select(); b.querySelector('span').textContent = 'Selected, press Ctrl+C'; }
  setTimeout(() => (b.querySelector('span').textContent = 'Copy'), 1800);
});
let armed = false;
document.getElementById('clear').addEventListener('click', (e) => {
  const s = e.currentTarget.querySelector('span');
  if (!armed) { armed = true; s.textContent = 'Click again to clear'; setTimeout(() => { armed = false; s.textContent = 'Clear picks'; }, 3000); return; }
  armed = false; s.textContent = 'Clear picks'; picks = {}; save();
});
render();
</script></body></html>`;
writeFileSync(join(root, 'pick.html'), html);
console.log('pick.html', (html.length / 1e6).toFixed(2), 'MB,', items.length, 'renders');
