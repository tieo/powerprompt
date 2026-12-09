// Builds report.html: one self-contained page, screenshots inline. Reads results/
// (measure.mjs), work/subjects/*/judge-*.json (judge.mjs), work/calib (calibrate.mjs)
// and work/derive/*/summary.json (derive/validate.mjs); every part that is missing is
// left out.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const J = (p) => JSON.parse(readFileSync(p, 'utf8'));
const ls = (p) => (existsSync(p) ? readdirSync(p) : []);
import { isDrawnNumber } from './measure/checks.mjs';
import { src, resultsDir, subjectsDir, deriveDir, looksOf, DATA } from './data.mjs';

const R = [];
const rd = resultsDir;
for (const v of ls(rd).filter((d) => !d.endsWith('.json')))
  for (const m of ls(join(rd, v))) for (const f of ls(join(rd, v, m))) R.push({ ...J(join(rd, v, m, f)), file: f });

const VARIANTS = [
  ['c', 'C', 'one shot, player steps'],
  ['c-free', 'C-free', 'one shot, model steps'],
  ['c-tools', 'C-tools', 'agent: renders, looks, measures, at most 5 renders'],
  ['c-tools-concept', 'C-tools + concept', 'agent writes 3 concepts, picks one, builds it'],
  ['c-tools-refs', 'C-tools + refs', 'agent sees reference screenshots and a style bible'],
  ['c-tools-judge', 'C-tools + critic', 'each render returns an Opus critique; stop at 8'],
  ['c-tools-all', 'C-tools + all three', 'concept, references and critic together'],
];
// What a run cost: the generating model plus, for the critic variants, the critic's calls.
const costOf = (r) => (r.run.costUsd || 0) + (r.run.critic?.costUsd || 0);
const vname = (v) => (VARIANTS.find((x) => x[0] === v) || [v, v])[1];
const short = (m) => m.replace(/^claude-/, '').replace(/-5-5$/, '');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const mean = (xs) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null);
const runs = R.filter((r) => r.run && r.run.variant !== 'fixture');
const models = [...new Set(runs.map((r) => r.run.model))].sort((a, b) => a.includes('gpt') - b.includes('gpt') || a.localeCompare(b));
const combos = VARIANTS.flatMap(([v]) => models.map((m) => [v, m])).filter(([v, m]) => runs.some((r) => r.run.variant === v && r.run.model === m));
const reps = (v, m, s) => runs.filter((r) => r.run.variant === v && r.run.model === m && r.run.scene === s).sort((a, b) => (a.run.rep || 1) - (b.run.rep || 1));
const tokIn = (r) => (r.run.usage ? r.run.usage.input + r.run.usage.cacheCreate + r.run.usage.cacheRead : 0);
const derivedSums = ls(deriveDir).filter((m) => m !== 'stub' && existsSync(join(deriveDir, m, 'summary.json'))).map((m) => J(join(deriveDir, m, 'summary.json')));
// Checks per run: hand-written ones where the source has them, else the derived checks
// that survived validation (the first derivation model's).
function looksFor(r) {
  if (r.looks && r.looks.length) return r.looks;
  const key = `${r.run.variant}/${r.run.model}/${r.file.replace('.json', '')}`;
  const list = derivedSums.length ? derivedSums[0].onRuns?.[key] || [] : [];
  const meta = derivedSums.length ? Object.fromEntries(derivedSums[0].looks.map((l) => [l.id, l])) : {};
  return list.map((c) => ({ target: meta[c.id]?.target?.startsWith('element') ? c.id : 'scene', look: meta[c.id]?.look || '', part: meta[c.id]?.look || c.id, pass: c.pass, value: c.value }));
}
const lookFrac = (r) => {
  const L = looksFor(r);
  return L.length ? L.filter((c) => c.pass === true).length / L.length : null;
};

// Judge panel: only judges that passed calibration count; without a calibration
// every judge is shown and marked as not calibrated.
const calibF = join(root, 'work/calib/calibration.json');
const calib = existsSync(calibF) ? J(calibF) : null;
const trusted = calib ? Object.entries(calib.judges).filter(([, j]) => j.trusted).map(([n]) => n) : null;
function verdicts(r) {
  const d = join(subjectsDir, r.run.variant, r.run.model, r.file.replace('.json', ''));
  const out = {};
  for (const f of ls(d).filter((f) => f.startsWith('judge-'))) {
    const j = J(join(d, f));
    if (j.verdict && (!trusted || trusted.includes(j.judge))) out[j.judge] = j.verdict;
  }
  return out;
}
const panel = (r) => mean(Object.values(verdicts(r)).map((v) => v.overall));

// A bar with the spread of several runs: band from lowest to highest, tick at the mean.
function rbar(label, vals, max, fmt, cls = '') {
  vals = vals.filter((x) => x != null && isFinite(x));
  if (!vals.length) return `<div class="g"><span class="gl">${esc(label)}</span><span class="gt"></span><span class="gv">n/a</span></div>`;
  const lo = Math.min(...vals), hi = Math.max(...vals), mu = mean(vals);
  const p = (x) => Math.max(0, Math.min(100, (x / max) * 100));
  const txt = vals.length > 1 ? `${fmt(mu)} (${fmt(lo)} to ${fmt(hi)})` : fmt(mu);
  return `<div class="g ${cls}" title="${esc(label)}: ${esc(txt)}, ${vals.length} run(s)"><span class="gl">${esc(label)}</span><span class="gt"><i style="width:${p(mu).toFixed(1)}%"></i><u style="left:${p(lo).toFixed(1)}%;width:${Math.max(0.8, p(hi) - p(lo)).toFixed(1)}%"></u></span><span class="gv">${esc(txt)}</span></div>`;
}
function thr(label, vals, t, max, unit) {
  vals = vals.filter((x) => x != null && isFinite(x));
  const mu = mean(vals) ?? 0;
  const lo = vals.length ? Math.min(...vals) : 0, hi = vals.length ? Math.max(...vals) : 0;
  const p = (x) => Math.min(100, (x / max) * 100).toFixed(1);
  const fmt = (x) => x.toFixed(x < 1 ? 2 : 1) + unit;
  return `<div class="g ${lo >= t ? 'ok' : hi < t ? 'bad' : ''}" title="${esc(label)}: ${vals.map(fmt).join(', ')}; threshold ${t}${unit}"><span class="gl">${esc(label)}</span><span class="gt"><i style="width:${p(mu)}%"></i><u style="left:${p(lo)}%;width:${Math.max(0.8, p(hi) - p(lo))}%"></u><b style="left:${p(t)}%"></b></span><span class="gv">${vals.length > 1 ? fmt(lo) + ' to ' + fmt(hi) : fmt(mu)}</span></div>`;
}
const badge = (ok, text, title) => `<span class="chip ${ok === true ? 'ok' : ok === false ? 'bad' : 'unk'}" title="${esc(title || text)}">${esc(text)}</span>`;

const maxWall = Math.max(1, ...runs.map((r) => r.run.wallMs || 0));
const maxOut = Math.max(1, ...runs.map((r) => r.run.usage?.output || 0));
let uid = 0;

function cell(v, m, sid) {
  const rs = reps(v, m, sid);
  const head = `<h4><span class="vn">${vname(v)}</span> ${esc(short(m))} <small>${rs.length} run${rs.length === 1 ? '' : 's'}</small></h4>`;
  if (!rs.length) return `<div class="cell">${head}<div class="none">not run</div></div>`;
  const ok = rs.filter((r) => r.res);
  const name = `c${uid++}`;
  // One radio per run switches the screenshot strip without script.
  const tabs = rs.map((r, i) => `<input type="radio" name="${name}" id="${name}-${i}" ${i ? '' : 'checked'}><label for="${name}-${i}" title="screenshots of run ${r.run.rep || i + 1}">${r.run.rep || i + 1}</label>`).join('');
  const strips = rs
    .map((r) => (r.res ? `<div class="strip">${r.res.steps.map((s, k) => `<figure><img loading="lazy" src="${s.jpeg}" alt="step ${k + 1}"><figcaption>${k + 1}</figcaption></figure>`).join('')}</div>` : `<div class="strip none bad">${esc(String(r.failed || r.run.parseError || 'no output').slice(0, 140))}</div>`))
    .join('');
  const g = [
    rbar('looks', ok.map(lookFrac), 1, (x) => Math.round(x * 100) + '%', (mean(ok.map(lookFrac).filter((x) => x != null)) ?? 1) >= 0.85 ? 'ok' : (mean(ok.map(lookFrac).filter((x) => x != null)) ?? 1) < 0.5 ? 'bad' : ''),
    rbar('beauty', ok.map(panel), 10, (x) => x.toFixed(1), 'beauty'),
    rbar('time', rs.map((r) => r.run.wallMs), maxWall, (x) => (x / 1000).toFixed(0) + ' s'),
    rbar('tokens out', rs.map((r) => r.run.usage?.output || 0), maxOut, (x) => (x / 1000).toFixed(1) + 'k'),
  ];
  if (v.startsWith('c-tools')) g.push(rbar('renders', rs.map((r) => r.run.renders || 0), 5, (x) => x.toFixed(1)));
  g.push(rbar('cost', rs.map(costOf), Math.max(0.01, ...runs.map(costOf)), (x) => '$' + x.toFixed(2)));
  if (sid === 's4' || sid === 'sci-entropie') {
    const ks = ok.map((r) => Object.values(r.res.steps[0].snap.crooked || {}).find(Boolean)).filter(Boolean);
    g.push(thr('angle spread', ks.map((k) => k.angleSd), 10, 35, '°'), thr('height spread', ks.map((k) => k.heightSd), 0.12, 0.5, 'em'));
  }
  // Per look part: how many runs passed it.
  const parts = new Map();
  for (const r of ok)
    for (const c of looksFor(r)) {
      const k = c.target + '|' + c.part;
      if (!parts.has(k)) parts.set(k, { ...c, n: 0, p: 0, values: [] });
      const e = parts.get(k);
      e.n++;
      if (c.pass === true) e.p++;
      e.values.push(c.value);
    }
  const chips = [...parts.values()].map((e) => `<span class="chip ${e.p === e.n ? 'ok' : e.p === 0 ? 'bad' : 'mid'}" title="${esc(e.look)} → ${esc(e.part)}: ${esc(e.values.join(' | '))}">${esc((e.target === 'scene' ? '' : e.target.replace(/^s\d-/, '') + ' ') + e.part)} ${e.n > 1 ? e.p + '/' + e.n : ''}</span>`).join('');
  const sum = (f) => ok.filter(f).length;
  const n = ok.length;
  const badges = [
    badge(n === rs.length, `${n}/${rs.length} usable`),
    badge(sum((r) => r.contract.wordsExact) === n, `words exact ${sum((r) => r.contract.wordsExact)}/${n}`),
    badge(sum((r) => !r.contract.clipped) === n, `no clipping ${sum((r) => !r.contract.clipped)}/${n}`),
    badge(sum((r) => r.contract.stepping) === n, `stepping ${sum((r) => r.contract.stepping)}/${n}`, 'steps reached with keys and no model; back returns'),
    badge(sum((r) => r.contract.patch?.ok && !r.contract.patch.errors) === n, `text edit ${sum((r) => r.contract.patch?.ok && !r.contract.patch.errors)}/${n}`, 'words patched by id with no model call'),
  ].join('');
  return `<div class="cell">${head}<div class="tabs">${tabs}<div class="strips">${strips}</div></div>${g.join('')}<div class="chips">${chips}</div><div class="chips">${badges}</div></div>`;
}

function totals() {
  return `<div class="sum">${combos
    .map(([v, m]) => {
      const rs = runs.filter((r) => r.run.variant === v && r.run.model === m);
      const byRep = new Map();
      for (const r of rs) {
        const k = r.run.rep || 1;
        if (!byRep.has(k)) byRep.set(k, []);
        byRep.get(k).push(r);
      }
      const per = [...byRep.values()];
      const okR = (g) => g.filter((r) => r.res);
      const looksPer = per.map((g) => mean(okR(g).map(lookFrac).filter((x) => x != null)));
      const beautyPer = per.map((g) => mean(okR(g).map(panel).filter((x) => x != null)));
      const wallPer = per.map((g) => g.reduce((a, r) => a + (r.run.wallMs || 0), 0));
      const inPer = per.map((g) => g.reduce((a, r) => a + tokIn(r), 0));
      const outPer = per.map((g) => g.reduce((a, r) => a + (r.run.usage?.output || 0), 0));
      const cost = rs.reduce((a, r) => a + costOf(r), 0) / Math.max(1, per.length);
      const ks = rs.filter((r) => r.run.scene === 's4' && r.res).map((r) => r.res.steps[0].snap.crooked?.['s4-e1']?.angleSd);
      const okAll = rs.filter((r) => r.res);
      const cnt = (f) => okAll.filter(f).length;
      return `<div class="srow"><h4><span class="vn">${vname(v)}</span> ${esc(short(m))} <small>${per.length} run${per.length === 1 ? '' : 's'} of ${src.structure.scenes.length} scenes</small></h4>
${rbar('looks', looksPer, 1, (x) => Math.round(x * 100) + '%')}
${rbar('beauty', beautyPer, 10, (x) => x.toFixed(1), 'beauty')}
${ks.length ? thr('crooked angle', ks, 10, 35, '°') : ''}
${rbar('time, 4 scenes', wallPer, Math.max(1, ...wallPer) * 1.2, (x) => (x / 1000).toFixed(0) + ' s')}
${rbar('tokens in', inPer, Math.max(1, ...inPer) * 1.2, (x) => (x / 1000).toFixed(0) + 'k')}
${rbar('tokens out', outPer, Math.max(1, ...outPer) * 1.2, (x) => (x / 1000).toFixed(0) + 'k')}
<div class="chips">${badge(okAll.length === rs.length, `${okAll.length}/${rs.length} usable`)}${badge(cnt((r) => r.contract.wordsExact) === okAll.length, 'words exact')}${badge(cnt((r) => !r.contract.clipped) === okAll.length, `no clipping ${cnt((r) => !r.contract.clipped)}/${okAll.length}`)}${badge(cnt((r) => r.contract.stepping) === okAll.length, `stepping ${cnt((r) => r.contract.stepping)}/${okAll.length}`)}${cost ? badge(null, `$${cost.toFixed(2)} per run`, 'list price the CLI reports; billed to the subscription') : ''}</div></div>`;
    })
    .join('')}</div>`;
}

function calibration() {
  if (!calib) return '';
  const cd = join(root, 'work/calib');
  const subs = ls(cd).filter((d) => existsSync(join(cd, d, 'subject.json'))).map((d) => ({ d, ...J(join(cd, d, 'subject.json')) }));
  const img = (s) => {
    const f = join(cd, s.d, s.shots[0]);
    return `data:${f.endsWith('.png') ? 'image/png' : 'image/jpeg'};base64,${readFileSync(f).toString('base64')}`;
  };
  const judges = Object.entries(calib.judges);
  const tiles = subs
    .sort((a, b) => (a.kind === b.kind ? a.d.localeCompare(b.d) : a.kind === 'reference' ? -1 : 1))
    .map((s) => `<div class="cell"><h4>${badge(s.kind === 'reference', s.kind === 'reference' ? 'reference' : 'first chat')} ${esc(s.d)}</h4><div class="strip"><figure><img loading="lazy" src="${img(s)}" alt="${esc(s.d)}"><figcaption>${s.shots.length}</figcaption></figure></div>${judges.map(([n, j]) => (j.scores[s.d] ? rbar(n, [j.scores[s.d].overall], 10, (x) => x.toFixed(1), s.kind === 'reference' ? 'ok' : 'bad') : '')).join('')}${s.source ? `<div class="src">${esc(s.source)}<br>${esc(s.url)}</div>` : ''}</div>`)
    .join('');
  const rows = judges.map(([n, j]) => `<div class="srow"><h4>${esc(n)} ${badge(j.trusted, j.trusted ? 'trusted' : 'rejected', `references mean at least ${calib.rule.refMean}, first chat mean at most ${calib.rule.oldMean}, lowest reference at least ${calib.rule.gap} above the highest first-chat scene`)}</h4>${rbar('references', [j.refMean], 10, (x) => x.toFixed(1), 'ok')}${rbar('first chat', [j.oldMean], 10, (x) => x.toFixed(1), 'bad')}${rbar('gap', [Math.max(0, j.gap ?? 0)], 10, (x) => x.toFixed(1))}${j.errors.length ? badge(false, `${j.errors.length} errors`, j.errors.join('\n')) : ''}</div>`).join('');
  return `<section><h2>Beauty judge calibration <small>each judge alone, references from real talks vs the first chat's output</small></h2><div class="sum">${rows}</div><div class="grid" style="margin-top:12px">${tiles}</div></section>`;
}

function derived() {
  const dd = deriveDir;
  const sums = ls(dd).filter((m) => m !== 'stub' && existsSync(join(dd, m, 'summary.json'))).map((m) => J(join(dd, m, 'summary.json')));
  if (!sums.length) return '';
  return `<section><h2>Derived checks <small>a model writes the check from the look text; kept only if it passes its good render and fails its bad one</small></h2><div class="sum">${sums
    .map((s) => {
      // Agreement with the hand-written checks on the same runs, scene by scene.
      let agree = 0;
      let total = 0;
      for (const [key, list] of Object.entries(s.onRuns || {})) {
        const r = runs.find((x) => `${x.run.variant}/${x.run.model}/${x.file.replace('.json', '')}` === key);
        if (!r || !r.looks || !list.length) continue;
        total++;
        if (r.looks.every((c) => c.pass === true) === list.every((c) => c.pass === true)) agree++;
      }
      return `<div class="srow"><h4>${esc(short(s.model))}</h4>${rbar('survived', [s.survived], s.total, (x) => `${x}/${s.total}`, 'ok')}${total ? rbar('agrees with hand checks', [agree / total], 1, (x) => Math.round(x * 100) + '%') : ''}<div class="chips">${s.looks.map((l) => badge(l.survived, l.id, `${l.look}: ${l.reason}`)).join('')}</div></div>`;
    })
    .join('')}</div></section>`;
}

function fixtures() {
  const fx = R.filter((r) => r.run && r.run.variant === 'fixture' && r.res);
  const order = ['rotated-line', 'same-tilt', 'mild-wobble', 'jagged'];
  fx.sort((a, b) => order.indexOf(a.run.model) - order.indexOf(b.run.model));
  if (!fx.length) return '';
  return `<section><h2>Crooked check <small>known renders of s4: fails a rotated straight line, passes jagged letters</small></h2><div class="grid">${fx
    .map((r) => {
      const k = r.res.steps[0].snap.crooked['s4-e1'];
      return `<div class="cell"><h4>${esc(r.run.model)} ${badge(k.pass, k.pass ? 'passes' : 'fails')}</h4><div class="strip"><figure><img src="${r.res.steps[0].jpeg}" alt="${esc(r.run.model)}"></figure></div>${thr('angle spread', [k.angleSd], 10, 35, '°')}${thr('height spread', [k.heightSd], 0.12, 0.5, 'em')}${thr('distinct', [k.neighbourFrac], 0.6, 1, '')}</div>`;
    })
    .join('')}</div></section>`;
}

function captures() {
  const all = [];
  for (const r of runs) if (r.res) r.res.steps.forEach((s, k) => s.capture && all.push({ r, k, s, c: s.capture }));
  const sf = join(rd, 'capture-stress.json');
  const stress = existsSync(sf) ? J(sf) : [];
  if (!all.length && !stress.length) return '';
  const ok = all.filter((x) => !x.c.error).sort((a, b) => b.c.mean - a.c.mean);
  const lbl = (x) => `${vname(x.r.run.variant)} ${short(x.r.run.model)} ${x.r.run.scene} r${x.r.run.rep || 1} · ${x.k + 1}`;
  const worst = ok.slice(0, 3).map((x) => `<div class="cell"><h4>${esc(lbl(x))}</h4><div class="pair"><figure><img src="${x.s.jpeg}" alt="headless"><figcaption>headless</figcaption></figure><figure><img src="${x.c.jpeg}" alt="in page"><figcaption>in page</figcaption></figure></div>${rbar('differing px', [x.c.frac], 0.05, (v) => (v * 100).toFixed(1) + ' %', x.c.frac > 0.01 ? 'bad' : 'ok')}${rbar('capture', [x.c.ms], 2000, (v) => v.toFixed(0) + ' ms')}</div>`).join('');
  const hard = stress.map((s) => `<div class="cell"><h4>${esc(s.name)} ${badge(!s.error && s.frac < 0.01, s.error ? 'fails' : s.frac < 0.01 ? 'same' : 'differs')}</h4>${s.inPage && s.frac >= 0.01 ? `<div class="pair"><figure><img src="${s.headless}" alt="headless"><figcaption>headless</figcaption></figure><figure><img src="${s.inPage}" alt="in page"><figcaption>in page</figcaption></figure></div>` : ''}${rbar('differing px', [s.frac || 0], 0.05, (v) => (v * 100).toFixed(1) + ' %', s.frac >= 0.01 || s.error ? 'bad' : 'ok')}${rbar('capture', [s.ms], 2000, (v) => v.toFixed(0) + ' ms')}</div>`).join('');
  const med = ok.map((x) => x.c.ms).sort((a, b) => a - b)[Math.floor(ok.length / 2)] || 0;
  return `<section><h2>In-page capture <small>modern-screenshot vs headless${ok.length ? `, ${ok.length} states, median ${med.toFixed(0)} ms` : ''}</small></h2>${worst ? `<h3>Worst 3 states of the runs</h3><div class="grid">${worst}</div>` : ''}${hard ? `<h3>Hard cases</h3><div class="grid">${hard}</div>` : ''}</section>`;
}

// Edit replays of a talk (talk/replay.mjs): per edit, each arm's beauty before and
// after on the scenes it touched, its checks, whether the untouched scenes stayed
// byte-identical, and its cost. The winner passes every check and keeps the scenes it
// must not touch; among those the higher beauty wins, and within half a point the
// cheaper one.
function replays() {
  const wd = join(root, 'work');
  const talks = ls(wd).filter((t) => existsSync(join(wd, t, 'replay.json')));
  if (!talks.length) return '';
  const ARMN = { patch: 'patch', redesign: 'redesign', escalate: 'patch, escalate on failure' };
  return talks
    .map((t) => {
      const R = J(join(wd, t, 'replay.json'));
      const rows = R.steps.map((st) => {
        const summary = Object.fromEntries(
          Object.entries(st.arms).map(([a, r]) => {
            const sc = Object.values(r.scenes);
            const model = sc.filter((x) => x.beautyAfter != null);
            const after = mean(model.map((x) => x.beautyAfter));
            const beforeB = mean(model.filter((x) => x.beautyBefore != null).map((x) => x.beautyBefore));
            const fails = sc.filter((x) => (x.cutAfter ?? x.cut ?? 0) > 0 || (x.missing || []).length || (x.foreign || []).filter((t) => !isDrawnNumber(t)).length || x.errors).length;
            const ok = fails === 0 && r.identical && r.idsKept;
            return [a, { after, before: beforeB, fails, ok, cost: r.cost, r, paths: sc.map((x) => x.path) }];
          }),
        );
        // Edits no arm needed a model for take the same path everywhere: one card, no winner.
        const same = Object.values(summary).every((x) => x.after == null) && new Set(Object.values(summary).map((x) => JSON.stringify(x.paths))).size === 1;
        if (same) {
          const x = Object.values(summary)[0];
          const label = [...new Set(x.paths)].join(', ') || 'nothing to regenerate';
          return `<div class="srow"><h4>${st.n}. ${esc(st.kind)}${st.level ? ' · ' + esc(st.level) : ''} <small>same in every arm, no model</small></h4><div class="arm"><div class="none">${esc(label)}</div>${rbar('cost', [x.cost], 1.5, (v) => '$' + v.toFixed(2))}<div class="chips">${badge(x.fails === 0, x.fails ? `${x.fails} scenes fail checks` : 'checks pass')}${badge(x.r.identical, x.r.identical ? 'others untouched' : 'a scene was regenerated for cut-off text')}${badge(x.r.idsKept, 'ids kept')}</div></div></div>`;
        }
        const cands = Object.entries(summary).filter(([, x]) => x.ok);
        let win = null;
        if (cands.length) {
          const best = Math.max(...cands.map(([, x]) => x.after ?? -1));
          const near = cands.filter(([, x]) => (x.after ?? -1) >= best - 0.5).sort((a, b) => a[1].cost - b[1].cost);
          win = near[0][0];
        }
        const cells = Object.entries(summary)
          .map(([a, x]) => `<div class="arm${a === win ? ' win' : ''}"><h4>${esc(ARMN[a] || a)} ${a === win ? badge(true, 'wins') : ''}</h4>${x.after != null ? rbar('beauty after', [x.after], 10, (v) => v.toFixed(1), 'beauty') + rbar('beauty before', [x.before ?? 0], 10, (v) => v.toFixed(1)) : `<div class="none">${esc([...new Set(x.paths)].join(', ') || 'nothing to do')}</div>`}${rbar('cost', [x.cost], 1.5, (v) => '$' + v.toFixed(2))}<div class="chips">${badge(x.fails === 0, x.fails ? `${x.fails} scenes fail checks` : 'checks pass')}${badge(x.r.identical, x.r.identical ? 'others untouched' : 'touched others')}${badge(x.r.idsKept, 'ids kept')}${x.r.refused ? badge(false, `${x.r.refused} patches refused`) : ''}${x.r.touchesWords ? badge(false, `${x.r.touchesWords} touched words`) : ''}${x.r.escalated ? badge(null, `${x.r.escalated} escalated`) : ''}${x.r.cutRedesigns ? badge(null, `${x.r.cutRedesigns} redesigned for cut-off text`) : ''}</div></div>`)
          .join('');
        return `<div class="srow"><h4>${st.n}. ${esc(st.kind)}${st.level ? ' · ' + esc(st.level) : ''} <small>${Object.keys(Object.values(st.arms)[0].scenes).length} scene(s) touched</small></h4><div class="arms">${cells}</div></div>`;
      });
      return `<section><h2>Edit replay: ${esc(t)} <small>${R.steps.length} edits, three arms from one start, spend $${R.spend.toFixed(2)}</small></h2><div class="rep">${rows.join('')}</div></section>`;
    })
    .join('');
}

const scenes = src.structure.scenes
  .map((sc) => {
    const looks = looksOf(sc);
    return `<section><h2>${sc.id} <small>${sc.states.length ? sc.states.length + ' states' : '1 state'}</small></h2><div class="looks">${looks.map((l) => `<span>${esc(l)}</span>`).join('')}</div><div class="grid">${combos.map(([v, m]) => cell(v, m, sc.id)).join('') || '<div class="none">no runs yet</div>'}</div></section>`;
  })
  .join('');

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pipeline Shapes</title>
<style>
:root{--bg:#f6f7f9;--card:#fff;--ink:#1b1f27;--mut:#667085;--line:#e3e6eb;--ok:#1f9d55;--bad:#d64545;--mid:#c98a00;--unk:#98a2b3;--bar:#4f6bed;--beauty:#a347d1;--tr:#eef0f4;color-scheme:light}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#0f1115;--card:#171a21;--ink:#e6e8ee;--mut:#8b93a5;--line:#262b35;--ok:#3ccf7a;--bad:#ff6b6b;--mid:#f0b429;--unk:#5f6b80;--bar:#7b93ff;--beauty:#c77dff;--tr:#222733;color-scheme:dark}}
:root[data-theme=dark]{--bg:#0f1115;--card:#171a21;--ink:#e6e8ee;--mut:#8b93a5;--line:#262b35;--ok:#3ccf7a;--bad:#ff6b6b;--mid:#f0b429;--unk:#5f6b80;--bar:#7b93ff;--beauty:#c77dff;--tr:#222733;color-scheme:dark}
body{background:var(--bg);color:var(--ink);font:14px/1.4 system-ui,sans-serif;margin:0;padding:16px clamp(16px,3vw,40px) 48px}
h1{font-size:20px;margin:8px 0 4px}h2{font-size:16px;margin:28px 0 8px}h3{font-size:13px;margin:14px 0 6px;color:var(--mut)}h2 small,h1 small,h4 small{color:var(--mut);font-weight:400;font-size:12px;margin-left:6px}
h4{margin:0 0 8px;font-size:13px;display:flex;gap:6px;align-items:center;flex-wrap:wrap}.vn{background:var(--ink);color:var(--bg);border-radius:4px;padding:0 6px;font-size:11px}
.grid,.sum{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:12px}
.cell,.srow{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px;min-width:0}
.strip{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:6px;margin-bottom:8px}
.strip figure,.pair figure{margin:0;flex:0 0 100%;scroll-snap-align:start;position:relative}
.strip img,.pair img{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:6px;display:block;background:#000}
figcaption{position:absolute;right:6px;bottom:6px;background:#000a;color:#fff;font-size:11px;border-radius:4px;padding:0 5px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px}
.tabs{display:flex;flex-wrap:wrap;gap:4px;align-items:center}.tabs input{position:absolute;opacity:0;pointer-events:none}
.tabs label{font-size:11px;border:1px solid var(--line);border-radius:999px;min-width:24px;padding:2px 8px;text-align:center;cursor:pointer;color:var(--mut)}
.tabs input:checked+label{background:var(--ink);color:var(--bg);border-color:var(--ink)}.tabs input:focus-visible+label{outline:2px solid var(--bar)}
.strips{flex-basis:100%;margin-top:6px}.strips>.strip{display:none}
${[0, 1, 2, 3, 4].map((i) => `.tabs input:nth-of-type(${i + 1}):checked~.strips>.strip:nth-child(${i + 1})`).join(',')}{display:flex}
.g{display:grid;grid-template-columns:88px 1fr 118px;align-items:center;gap:6px;font-size:11px;margin:3px 0}
.gl{color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gv{text-align:right;font-variant-numeric:tabular-nums}
.gt{height:8px;background:var(--tr);border-radius:4px;position:relative}.gt i{display:block;height:100%;background:var(--bar);border-radius:4px;opacity:.45}
.gt u{position:absolute;top:0;height:100%;background:var(--bar);border-radius:4px}
.gt b{position:absolute;top:-3px;width:2px;height:14px;background:var(--ink)}
.g.ok .gt i,.g.ok .gt u{background:var(--ok)}.g.bad .gt i,.g.bad .gt u{background:var(--bad)}.g.beauty .gt i,.g.beauty .gt u{background:var(--beauty)}
.chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}
.chip{font-size:11px;border-radius:999px;padding:1px 8px;border:1px solid currentColor;cursor:help}
.chip.ok{color:var(--ok)}.chip.bad{color:var(--bad)}.chip.mid{color:var(--mid)}.chip.unk{color:var(--unk)}
.looks{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}.looks span{background:var(--card);border:1px solid var(--line);border-radius:6px;padding:2px 8px;font-size:12px}
.none{color:var(--mut);padding:24px 0;text-align:center;font-size:12px}.none.bad{color:var(--bad)}
.src{font-size:11px;color:var(--mut);margin-top:6px;overflow-wrap:anywhere}
.rep{display:grid;gap:12px}.arms{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:8px}.arm{border:1px solid var(--line);border-radius:8px;padding:8px}.arm.win{border-color:var(--ok);box-shadow:0 0 0 1px var(--ok)}
.legend{display:flex;gap:10px;flex-wrap:wrap;font-size:12px;color:var(--mut)}
</style></head><body>
<h1>Pipeline shapes <small>${esc(DATA)}, ${src.structure.scenes.length} scenes · words inserted by id, never by the model · bars show the mean, the band the spread of runs</small></h1>
<div class="legend">${VARIANTS.map(([, n, d]) => `<span><span class="vn">${n}</span> ${esc(d)}</span>`).join('')}</div>
<section><h2>Totals</h2>${totals() || '<div class="none">no runs yet</div>'}</section>
${replays()}
${calibration()}
${derived()}
${fixtures()}
${scenes}
${captures()}
</body></html>`;
writeFileSync(join(root, 'report.html'), html);
console.log('report.html', (html.length / 1e6).toFixed(2), 'MB');
