// Builds report.html from results/: one self-contained page, screenshots inline.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const src = JSON.parse(readFileSync(join(root, 'data/source.json'), 'utf8'));
const R = [];
const rd = join(root, 'results');
for (const v of existsSync(rd) ? readdirSync(rd).filter((d) => !d.endsWith(".json")) : [])
  for (const m of readdirSync(join(rd, v)))
    for (const f of readdirSync(join(rd, v, m))) R.push(JSON.parse(readFileSync(join(rd, v, m, f), 'utf8')));

const VARIANTS = [
  ['c', 'C', 'one shot, player steps'],
  ['c-free', 'C-free', 'one shot, model steps'],
  ['c-tools', 'C-tools', 'agent, renders and measures, ≤5 renders'],
];
const short = (m) => m.replace(/^claude-/, '').replace(/-5-5$/, '');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const runs = R.filter((r) => r.run && r.run.variant !== 'fixture');
const models = [...new Set(runs.map((r) => r.run.model))].sort((a, b) => (a.includes('gpt') - b.includes('gpt')) || a.localeCompare(b));
const combos = VARIANTS.flatMap(([v]) => models.map((m) => [v, m])).filter(([v, m]) => runs.some((r) => r.run.variant === v && r.run.model === m));
const find = (v, m, s) => runs.find((r) => r.run.variant === v && r.run.model === m && r.run.scene === s);
const tokens = (r) => (r.run.usage ? r.run.usage.input + r.run.usage.cacheCreate + r.run.usage.cacheRead : 0);
const maxWall = Math.max(1, ...runs.map((r) => r.run.wallMs || 0));
const maxTok = Math.max(1, ...runs.map(tokens));
const maxOut = Math.max(1, ...runs.map((r) => r.run.usage?.output || 0));

const bar = (label, val, max, text, cls = '') =>
  `<div class="g ${cls}" title="${esc(label)}: ${esc(text)}"><span class="gl">${esc(label)}</span><span class="gt"><i style="width:${Math.max(1.5, Math.min(100, (val / max) * 100)).toFixed(1)}%"></i></span><span class="gv">${esc(text)}</span></div>`;
const thr = (label, val, t, max, unit) =>
  `<div class="g ${val >= t ? 'ok' : 'bad'}" title="${esc(label)}: ${val.toFixed(2)}${unit}, threshold ${t}${unit}"><span class="gl">${esc(label)}</span><span class="gt"><i style="width:${Math.min(100, (val / max) * 100).toFixed(1)}%"></i><b style="left:${((t / max) * 100).toFixed(1)}%"></b></span><span class="gv">${val.toFixed(val < 1 ? 2 : 1)}${unit}</span></div>`;
const chip = (c) => `<span class="chip ${c.pass === true ? 'ok' : c.pass === false ? 'bad' : 'unk'}" title="${esc(c.look)} → ${esc(c.part)}: ${esc(c.value)}">${esc(c.target === 'scene' ? c.part : c.target.replace(/^s\d-/, '') + ' ' + c.part)}</span>`;
const badge = (ok, text, title) => `<span class="chip ${ok === true ? 'ok' : ok === false ? 'bad' : 'unk'}" title="${esc(title || text)}">${esc(text)}</span>`;

function cell(r, v, m) {
  if (!r) return `<div class="cell empty"><h4>${v.toUpperCase()} · ${short(m)}</h4><div class="none">not run</div></div>`;
  const head = `<h4><span class="vn">${VARIANTS.find((x) => x[0] === v)[1]}</span> ${esc(short(m))}</h4>`;
  const run = r.run;
  const gauges = [
    bar('time', run.wallMs, maxWall, `${(run.wallMs / 1000).toFixed(0)} s`),
    bar('in', tokens(r), maxTok, `${(tokens(r) / 1000).toFixed(1)}k`),
    bar('out', run.usage?.output || 0, maxOut, `${((run.usage?.output || 0) / 1000).toFixed(1)}k`),
  ];
  if (v === 'c-tools') gauges.push(bar('turns', run.turns || 0, 40, `${run.turns} · ${run.renders} renders`));
  if (r.failed || !r.res) return `<div class="cell">${head}<div class="none bad">${esc(String(r.failed || 'no output').slice(0, 160))}</div>${gauges.join('')}</div>`;
  const shots = r.res.steps.map((s, k) => `<figure><img loading="lazy" src="${s.jpeg}" alt="step ${k + 1}"><figcaption>${k + 1}</figcaption></figure>`).join('');
  const L = r.looks;
  const passN = L.filter((c) => c.pass === true).length;
  gauges.unshift(bar('looks', passN, L.length || 1, `${passN}/${L.length}`, passN === L.length ? 'ok' : passN / L.length < 0.5 ? 'bad' : ''));
  const k = r.res.steps[0].snap.crooked && r.res.steps[0].snap.crooked['s4-e1'];
  if (run.scene === 's4' && k) gauges.push(thr('angle sd', k.angleSd, 10, 30, '°'), thr('height sd', k.heightSd, 0.12, 0.4, 'em'));
  const c = r.contract;
  const badges = [
    badge(c.wordsExact, 'words exact', c.missing.length ? 'missing ids: ' + c.missing.join(' ') : ''),
    badge(c.clipped === 0, c.clipped ? `${c.clipped} clipped` : 'no clipping'),
    badge(c.stepping, `${c.steps}/${c.minSteps} steps`, 'steps reached with keys, no model; back returns'),
    badge(c.patch ? c.patch.ok && !c.patch.errors : null, c.patch ? `text edit ${c.patch.ms.toFixed(1)} ms` : 'text edit', 'words patched by id, no model call'),
    c.foreign.length ? badge(false, `own words: ${c.foreign.slice(0, 3).join(', ')}`) : '',
    c.errors.length ? badge(false, `${c.errors.length} js errors`, c.errors.join('\n')) : '',
    c.overlaps ? badge(false, `${c.overlaps} overlaps`, 'word elements whose letters overlap') : '',
  ].join('');
  return `<div class="cell">${head}<div class="strip">${shots}</div>${gauges.join('')}<div class="chips">${L.map(chip).join('')}</div><div class="chips">${badges}</div></div>`;
}

function summary() {
  const rows = combos.map(([v, m]) => {
    const rs = ['s1', 's2', 's3', 's4'].map((s) => find(v, m, s)).filter(Boolean);
    const ok = rs.filter((r) => r.looks);
    const L = ok.flatMap((r) => r.looks);
    const pass = L.filter((c) => c.pass === true).length;
    const k = find(v, m, 's4')?.res?.steps[0].snap.crooked?.['s4-e1'];
    const wall = rs.reduce((a, r) => a + (r.run.wallMs || 0), 0);
    const tin = rs.reduce((a, r) => a + tokens(r), 0);
    const tout = rs.reduce((a, r) => a + (r.run.usage?.output || 0), 0);
    const cost = rs.reduce((a, r) => a + (r.run.costUsd || 0), 0);
    const clipped = ok.reduce((a, r) => a + r.contract.clipped, 0);
    const words = ok.every((r) => r.contract.wordsExact) && ok.length === 4;
    const step = ok.filter((r) => r.contract.stepping).length;
    const patch = ok.filter((r) => r.contract.patch?.ok && !r.contract.patch.errors).length;
    return { v, m, pass, n: L.length, k, wall, tin, tout, cost, clipped, words, step, patch, failed: rs.length - ok.length, count: rs.length };
  });
  const mw = Math.max(1, ...rows.map((r) => r.wall));
  const mt = Math.max(1, ...rows.map((r) => r.tin));
  return { rows, html: `<div class="sum">${rows.map((r) => `<div class="srow"><h4><span class="vn">${VARIANTS.find((x) => x[0] === r.v)[1]}</span> ${esc(short(r.m))}</h4>
${bar('looks', r.pass, r.n || 1, `${r.pass}/${r.n}`, r.pass / (r.n || 1) >= 0.75 ? 'ok' : r.pass / (r.n || 1) < 0.5 ? 'bad' : '')}
${r.k ? thr('crooked angle', r.k.angleSd, 10, 30, '°') : bar('crooked angle', 0, 1, 'n/a', 'bad')}
${bar('time, 4 scenes', r.wall, mw, `${(r.wall / 1000).toFixed(0)} s`)}
${bar('tokens in', r.tin, mt, `${(r.tin / 1000).toFixed(0)}k`)}
<div class="chips">${badge(r.failed === 0, r.failed ? `${r.failed} unusable` : '4/4 usable')}${badge(r.words, 'words exact')}${badge(r.clipped === 0, r.clipped ? `${r.clipped} clipped` : 'no clipping')}${badge(r.step === r.count, `stepping ${r.step}/${r.count}`)}${badge(r.patch === r.count, `text edit ${r.patch}/${r.count}`)}${r.cost ? badge(null, `$${r.cost.toFixed(2)}`, 'list price the CLI reports; billed to the subscription') : ''}</div></div>`).join('')}</div>` };
}

function fixtures() {
  const fx = R.filter((r) => r.run && r.run.variant === 'fixture' && r.res);
  const order = ['rotated-line', 'same-tilt', 'mild-wobble', 'jagged'];
  fx.sort((a, b) => order.indexOf(a.run.model) - order.indexOf(b.run.model));
  return fx
    .map((r) => {
      const k = r.res.steps[0].snap.crooked['s4-e1'];
      return `<div class="cell"><h4>${esc(r.run.model)} ${badge(k.pass, k.pass ? 'passes' : 'fails')}</h4><div class="strip"><figure><img src="${r.res.steps[0].jpeg}" alt="${esc(r.run.model)}"></figure></div>${thr('angle sd', k.angleSd, 10, 30, '°')}${thr('height sd', k.heightSd, 0.12, 0.4, 'em')}${thr('distinct', k.neighbourFrac, 0.6, 1, '')}</div>`;
    })
    .join('');
}

function captures() {
  const all = [];
  for (const r of runs) if (r.res) r.res.steps.forEach((s, k) => s.capture && all.push({ r, k, s, c: s.capture }));
  if (!all.length) return '';
  const failed = all.filter((x) => x.c.error);
  const ok = all.filter((x) => !x.c.error).sort((a, b) => b.c.mean - a.c.mean);
  const maxD = Math.max(0.02, ...ok.map((x) => x.c.mean));
  const lbl = (x) => `${VARIANTS.find((v) => v[0] === x.r.run.variant)[1]} ${short(x.r.run.model)} ${x.r.run.scene} · ${x.k + 1}`;
  const hist = ok.map((x) => bar(lbl(x), x.c.mean, maxD, `${(x.c.mean * 100).toFixed(1)} %`, x.c.frac > 0.05 ? 'bad' : x.c.frac > 0.01 ? '' : 'ok')).join('');
  const worst = ok.slice(0, 3).map((x) => `<div class="cell"><h4>${esc(lbl(x))}</h4><div class="pair"><figure><img src="${x.s.jpeg}" alt="headless"><figcaption>headless</figcaption></figure><figure><img src="${x.c.jpeg}" alt="in page"><figcaption>in page</figcaption></figure></div>${bar('differing px', x.c.frac, 1, `${(x.c.frac * 100).toFixed(1)} %`, 'bad')}${bar('capture', x.c.ms, 2000, `${x.c.ms.toFixed(0)} ms`)}</div>`).join('');
  const med = ok.map((x) => x.c.ms).sort((a, b) => a - b)[Math.floor(ok.length / 2)] || 0;
  const sf = join(root, 'results/capture-stress.json');
  const stress = existsSync(sf) ? JSON.parse(readFileSync(sf, 'utf8')) : [];
  const stressHtml = stress.length
    ? `<h3>Hard cases</h3><div class="grid">${stress
        .map((s) => `<div class="cell"><h4>${esc(s.name)} ${badge(!s.error && s.frac < 0.01, s.error ? 'fails' : s.frac < 0.01 ? 'same' : 'differs')}</h4>${s.inPage && s.frac >= 0.01 ? `<div class="pair"><figure><img src="${s.headless}" alt="headless"><figcaption>headless</figcaption></figure><figure><img src="${s.inPage}" alt="in page"><figcaption>in page</figcaption></figure></div>` : ''}${bar('differing px', s.frac || 0, 0.05, s.error ? esc(s.error).slice(0, 20) : `${((s.frac || 0) * 100).toFixed(1)} %`, s.frac >= 0.01 || s.error ? 'bad' : 'ok')}${bar('capture', s.ms, 2000, `${s.ms.toFixed(0)} ms`)}</div>`)
        .join('')}</div>`
    : '';
  return `<section><h2>In-page capture <small>modern-screenshot vs headless, ${ok.length} states, median ${med.toFixed(0)} ms${failed.length ? `, ${failed.length} failed` : ''}</small></h2>
<h3>Worst 3 states of the runs</h3><div class="grid">${worst}</div>${stressHtml}<details><summary>all states, mean pixel difference</summary><div class="hist">${hist}</div></details></section>`;
}

const S = summary();
const scenes = src.structure.scenes
  .map((sc) => {
    const looks = [sc.look, ...sc.states.map((s, i) => `${i + 1}: ${s.look}`), ...sc.elements.filter((e) => e.look).map((e) => `${e.id.replace(/^s\d-/, '')}: ${e.look}`)];
    return `<section><h2>${sc.id} <small>${sc.states.length ? sc.states.length + ' states' : ''}</small></h2><div class="looks">${looks.map((l) => `<span>${esc(l)}</span>`).join('')}</div>
<div class="grid">${combos.map(([v, m]) => cell(find(v, m, sc.id), v, m)).join('')}</div></section>`;
  })
  .join('');

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pipeline Shapes</title>
<style>
:root{--bg:#f6f7f9;--card:#fff;--ink:#1b1f27;--mut:#667085;--line:#e3e6eb;--ok:#1f9d55;--bad:#d64545;--unk:#98a2b3;--bar:#4f6bed;--tr:#eef0f4;color-scheme:light}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#0f1115;--card:#171a21;--ink:#e6e8ee;--mut:#8b93a5;--line:#262b35;--ok:#3ccf7a;--bad:#ff6b6b;--unk:#5f6b80;--bar:#7b93ff;--tr:#222733;color-scheme:dark}}
:root[data-theme=dark]{--bg:#0f1115;--card:#171a21;--ink:#e6e8ee;--mut:#8b93a5;--line:#262b35;--ok:#3ccf7a;--bad:#ff6b6b;--unk:#5f6b80;--bar:#7b93ff;--tr:#222733;color-scheme:dark}
body{background:var(--bg);color:var(--ink);font:14px/1.4 system-ui,sans-serif;margin:0;padding:16px clamp(16px,3vw,40px) 48px}
h1{font-size:20px;margin:8px 0 4px}h2{font-size:16px;margin:28px 0 8px}h3{font-size:13px;margin:14px 0 6px;color:var(--mut)}h2 small,h1 small{color:var(--mut);font-weight:400;font-size:12px;margin-left:6px}
h4{margin:0 0 8px;font-size:13px;display:flex;gap:6px;align-items:center;flex-wrap:wrap}.vn{background:var(--ink);color:var(--bg);border-radius:4px;padding:0 6px;font-size:11px}
.grid,.sum{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
.cell,.srow{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px;min-width:0}
.strip{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:6px;margin-bottom:8px}
.strip figure,.pair figure{margin:0;flex:0 0 100%;scroll-snap-align:start;position:relative}
.strip img,.pair img{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:6px;display:block;background:#000}
figcaption{position:absolute;right:6px;bottom:6px;background:#000a;color:#fff;font-size:11px;border-radius:4px;padding:0 5px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px}
.g{display:grid;grid-template-columns:88px 1fr 64px;align-items:center;gap:6px;font-size:11px;margin:3px 0}
.gl{color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gv{text-align:right;font-variant-numeric:tabular-nums}
.gt{height:8px;background:var(--tr);border-radius:4px;position:relative;overflow:visible}.gt i{display:block;height:100%;background:var(--bar);border-radius:4px}
.gt b{position:absolute;top:-3px;width:2px;height:14px;background:var(--ink)}
.g.ok .gt i{background:var(--ok)}.g.bad .gt i{background:var(--bad)}
.chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}
.chip{font-size:11px;border-radius:999px;padding:1px 8px;border:1px solid currentColor;cursor:help}
.chip.ok{color:var(--ok)}.chip.bad{color:var(--bad)}.chip.unk{color:var(--unk)}
.looks{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}.looks span{background:var(--card);border:1px solid var(--line);border-radius:6px;padding:2px 8px;font-size:12px}
.none{color:var(--mut);padding:24px 0;text-align:center;font-size:12px}.none.bad{color:var(--bad)}
.hist .g{grid-template-columns:minmax(120px,200px) 1fr 56px}
details{margin-top:10px}summary{cursor:pointer;color:var(--mut);font-size:12px}
.legend{display:flex;gap:10px;flex-wrap:wrap;font-size:12px;color:var(--mut)}
</style></head><body>
<h1>Pipeline shapes <small>source.typ, 4 scenes · words inserted by id, never by the model</small></h1>
<div class="legend">${VARIANTS.map(([, n, d]) => `<span><span class="vn">${n}</span> ${esc(d)}</span>`).join('')}</div>
<section><h2>Totals</h2>${S.html}${runs.some((r) => r.run.variant === 'c-tools') ? '' : `<div class="sum" style="margin-top:12px"><div class="srow"><h4><span class="vn">C-tools</span> sonnet, haiku ${badge(null, 'not run')}</h4><div class="chips">${badge(false, 'subscription weekly limit reached before the agent runs')}</div></div></div>`}</section>
<section><h2>Crooked check <small>known renders of scene s4: fails a rotated straight line, passes jagged letters</small></h2><div class="grid">${fixtures()}</div></section>
${scenes}
${captures()}
</body></html>`;
writeFileSync(join(root, 'report.html'), html);
console.log('report.html', (html.length / 1e6).toFixed(2), 'MB');
