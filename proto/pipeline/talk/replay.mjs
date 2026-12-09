// Replays a talk's edit script on generated results, in three arms from the same start:
//   patch      a scene the edit needs a model for gets an edit of its current code, made
//              by a model from the source diff (search/replace on html, css, js)
//   redesign   that scene is generated from scratch, as in the first generation
//   escalate   patch; when the patch is refused or fails its checks or loses 1.5 beauty
//              points, the redesign of that scene is used instead
// Word-only changes take the swap path in every arm (no model); a scene that then shows
// cut-off text is redesigned. Every step is measured in Chromium and the scenes a model
// touched are judged by Opus before and after. State is kept per edit in
// work/<talk>/replay.json, so a stopped run resumes.
//   node talk/replay.mjs <talk> [--budget 12]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright-core';
import { measureRun } from '../measure/run-scene.mjs';
import { contract } from '../measure/checks.mjs';
import { chromePath } from '../measure/chrome.mjs';
import { judge } from '../judge/judge.mjs';
import { sceneChanges } from './changes.mjs';
import { sceneBlocks } from './source.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const talk = args[0];
const bi = args.indexOf('--budget');
const BUDGET = bi > 0 ? Number(args[bi + 1]) : 12;
const MODEL = 'claude-haiku-5-5';
const ARMS = ['patch', 'redesign', 'escalate'];
const edits = JSON.parse(readFileSync(join(root, `../../bench/talks/${talk}.edits.json`), 'utf8')).edits;
const ver = (k) => JSON.parse(readFileSync(join(root, `data/${talk}/v${k}.json`), 'utf8'));
const srcOf = (k) => readFileSync(join(root, `data/${talk}/v${k}/${talk}.typ`), 'utf8');
const work = join(root, 'work', talk);
mkdirSync(work, { recursive: true });
const stateFile = join(work, 'replay.json');
const S = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : { spend: 0, steps: [], arms: null };
const save = () => writeFileSync(stateFile, JSON.stringify(S, null, 1));
const spend = (usd, what) => {
  S.spend += usd || 0;
  if (S.spend > BUDGET) {
    save();
    console.log(`budget: ${S.spend.toFixed(2)} USD passes ${BUDGET}, stopped at ${what}`);
    process.exit(3);
  }
};
const hash = (x) => createHash('sha1').update(JSON.stringify(x)).digest('hex').slice(0, 16);
const looksOf = (sc) =>
  [sc.context?.talkLook && `talk: ${sc.context.talkLook}`, sc.context?.chapterLook && `chapter: ${sc.context.chapterLook}`, sc.look && `scene: ${sc.look}`, ...sc.states.map((s, i) => s.look && `state ${i + 1}: ${s.look}`), ...sc.elements.map((e) => e.look && `${e.id}: ${e.look}`)].filter(Boolean);

// ---- model calls ----
function run(cmd, argv, env, timeoutMs) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const p = spawn(cmd, argv, { cwd: root, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    const timer = setTimeout(() => {
      try {
        process.kill(-p.pid, 'SIGTERM');
      } catch {}
    }, timeoutMs);
    p.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, out, err, ms: Date.now() - t0 });
    });
  });
}

// A scene designed from scratch for version k (shared by redesign and escalate).
async function redesign(k, sceneId) {
  const f = join(root, `runs/${talk}-v${k}/c-tools-all/${MODEL}/${sceneId}-r1.json`);
  const fresh = !existsSync(f);
  if (fresh) {
    const r = await run('node', ['generate.mjs', 'c-tools-all', MODEL, sceneId], { PP_DATA: `${talk}-v${k}`, PP_DATA_FILE: join(root, `data/${talk}/v${k}.json`) }, 40 * 60 * 1000);
    if (!existsSync(f)) return { out: null, error: (r.out + r.err).slice(-300), costUsd: 0, ms: r.ms };
  }
  const j = JSON.parse(readFileSync(f, 'utf8'));
  // spendUsd is what this call cost now; costUsd what the scene cost when it was made.
  return { out: j.out, error: j.parseError, costUsd: (j.costUsd || 0) + (j.critic?.costUsd || 0), spendUsd: fresh ? (j.costUsd || 0) + (j.critic?.costUsd || 0) : 0, ms: j.wallMs, renders: j.renders };
}

const PATCH_RULES = `

You update the code of one scene after its source changed. You get the scene's source before and after, the
changes the parser found, the new scene structure and the scene's current render. Reply with one JSON object and
nothing else:
{"steps": <number of steps, or null to keep it>, "edits": [{"field": "html" | "css" | "js", "search": "<exact text>", "replace": "<new text>"}]}
- Each search is copied exactly from the current render and occurs exactly once in its field; an empty search with an
  empty field sets the field.
- Change only what the source change needs; everything else stays byte for byte, including what is good.
- Word elements stay empty elements carrying their ids; never write words, never remove a word element whose id
  is still in the new structure, add an empty element for each new id.`;
const SYSTEM = readFileSync(join(root, 'prompts/common.md'), 'utf8') + readFileSync(join(root, 'prompts/c.md'), 'utf8') + PATCH_RULES;

function sceneSource(k, label) {
  const s = srcOf(k);
  const b = sceneBlocks(s).find((x) => x.label === label);
  return b ? s.slice(b.start, b.end) : '';
}

async function patchCall(kPrev, k, sc, changes, out) {
  const label = sc.id.replace(`${talk}-`, '');
  const before = ver(kPrev).structure.scenes.find((s) => s.id === sc.id);
  const user = `Scene ${sc.id}.\n\nContext before: ${JSON.stringify(before?.context)}\nContext after: ${JSON.stringify(sc.context)}\n\nSource before:\n${sceneSource(kPrev, label)}\nSource after:\n${sceneSource(k, label)}\nChanges: ${JSON.stringify(changes)}\n\nNew scene structure:\n${JSON.stringify({ id: sc.id, look: sc.look, context: sc.context, states: sc.states, elements: sc.elements })}\n\nCurrent render:\n${JSON.stringify(out)}\n`;
  const r = await run('claude', ['-p', '--model', MODEL, '--output-format', 'json', '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--no-session-persistence', '--disable-slash-commands', '--system-prompt', SYSTEM, user], {}, 10 * 60 * 1000);
  let j = {};
  try {
    j = JSON.parse(r.out);
  } catch {}
  const t = String(j.result || '');
  let p = null;
  try {
    p = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  } catch {}
  return { reply: p, costUsd: j.total_cost_usd || 0, ms: r.ms, error: p ? null : (j.result || r.out + r.err).slice(0, 200) };
}

// Applies a patch reply; refuses it when an edit writes the author's words or drops a
// word element, or when a search is not found exactly once.
function applyPatch(out, reply, sc, words) {
  if (!reply || !Array.isArray(reply.edits)) return { refused: 'no edits' };
  const lines = Object.values(words).flatMap((w) => (Array.isArray(w) ? w : Object.values(w.byState).flat())).filter((l) => l.length >= 5);
  const looks = looksOf(sc).join(' ');
  const next = { ...out };
  for (const e of reply.edits) {
    if (!['html', 'css', 'js'].includes(e.field)) return { refused: `field ${e.field}` };
    const cur = String(next[e.field] || '');
    const rep = String(e.replace ?? '');
    if (lines.some((l) => rep.includes(l) && !looks.includes(l))) return { refused: 'writes words', touchesWords: true };
    if (!e.search) {
      if (cur) return { refused: 'empty search on a non-empty field' };
      next[e.field] = rep;
      continue;
    }
    const a = cur.indexOf(e.search);
    if (a < 0 || cur.indexOf(e.search, a + 1) >= 0) return { refused: 'search not found exactly once' };
    next[e.field] = cur.slice(0, a) + rep + cur.slice(a + e.search.length);
  }
  if (reply.steps != null && Number.isFinite(reply.steps)) next.steps = reply.steps;
  const dropped = sc.elements.filter((e) => String(out.html || '').includes(`id="${e.id}"`) && !String(next.html || '').includes(`id="${e.id}"`));
  if (dropped.length) return { refused: `drops word elements ${dropped.map((e) => e.id).join(' ')}`, touchesWords: true };
  return { out: next };
}

// ---- measuring and judging ----
const browser = await chromium.launch({ executablePath: chromePath() });
async function measure(sc, words, out) {
  if (!out) return null;
  const res = await measureRun(browser, { scene: sc, words, out, mode: 'contract' }, {});
  const c = contract(res, sc);
  return { c, shots: res.steps.map((s) => s.full) };
}
async function beauty(sc, words, out, m, changedLooks) {
  if (!m) return null;
  const dir = join(work, 'judge', hash({ sc, words, out }));
  mkdirSync(dir, { recursive: true });
  const shots = m.shots.map((u, i) => {
    writeFileSync(join(dir, `step-${i}.jpg`), Buffer.from(u.split(',')[1], 'base64'));
    return `step-${i}.jpg`;
  });
  const looks = looksOf(sc).concat((changedLooks || []).map((l) => `CHANGED (score followsLook mainly on this): ${l}`));
  writeFileSync(join(dir, 'subject.json'), JSON.stringify({ id: sc.id, looks, shots }));
  const known = existsSync(join(dir, 'judge-opus.json'));
  const r = await judge('opus', dir);
  if (!known) spend(r.costUsd, `judge ${sc.id}`);
  return r.verdict ? { overall: r.verdict.overall, followsLook: r.verdict.followsLook, note: r.verdict.note } : null;
}
const failsChecks = (m) => !m || m.c.clipped > 0 || m.c.missing.length > 0 || m.c.foreign.length > 0 || m.c.errors.length > 0;

// ---- the replay ----
const v0 = ver(0);
if (!S.arms) {
  // The first generation of every scene, shared by all arms.
  const outs = {};
  await Promise.all(
    v0.structure.scenes.map(async (sc) => {
      const r = await redesign(0, sc.id);
      spend(r.spendUsd, `generate ${sc.id}`);
      outs[sc.id] = r.out;
    }),
  );
  const scores = {};
  for (const sc of v0.structure.scenes) {
    const m = await measure(sc, v0.words[sc.id], outs[sc.id]);
    scores[sc.id] = { beauty: await beauty(sc, v0.words[sc.id], outs[sc.id], m), cut: m?.c.clipped ?? null };
  }
  S.start = { scores, cost: S.spend };
  S.arms = Object.fromEntries(ARMS.map((a) => [a, { outs: { ...outs }, beauty: Object.fromEntries(Object.entries(scores).map(([id, s]) => [id, s.beauty?.overall ?? null])) }]));
  save();
  console.log(`start: 13 scenes generated, spend ${S.spend.toFixed(2)} USD`);
}

for (const e of edits) {
  if (S.steps.some((s) => s.n === e.n)) continue;
  const prev = ver(e.n - 1);
  const cur = ver(e.n);
  const changes = sceneChanges(prev, cur);
  const step = { n: e.n, kind: e.kind, level: e.level || null, arms: {} };
  // Redesigns this edit needs, generated once and shared.
  const modelScenes = Object.entries(changes).filter(([, c]) => c.model).map(([id]) => id);
  const t0 = Date.now();
  const red = {};
  await Promise.all(
    modelScenes.map(async (id) => {
      red[id] = await redesign(e.n, id);
      spend(red[id].spendUsd, `redesign ${id}`);
    }),
  );
  step.redesignMs = Date.now() - t0;
  for (const arm of ARMS) {
    const A = S.arms[arm];
    const r = { scenes: {}, cost: 0, ms: 0, swaps: 0, cutRedesigns: 0, refused: 0, touchesWords: 0, escalated: 0, identical: null, idsKept: null };
    const before = JSON.parse(JSON.stringify(A.outs));
    for (const id of Object.keys(A.outs)) if (!cur.structure.scenes.some((s) => s.id === id)) delete A.outs[id];
    for (const sc of cur.structure.scenes) {
      const ch = changes[sc.id] || { kinds: [], model: false };
      const words = cur.words[sc.id];
      if (!ch.kinds.length) continue;
      const rec = { kinds: ch.kinds };
      if (!ch.model) {
        if (!ch.kinds.includes('words')) continue;
        // Swap path: the same code with the new words; cut-off text sends it to a redesign.
        r.swaps++;
        const m = await measure(sc, words, A.outs[sc.id]);
        rec.path = 'swap';
        rec.cut = m?.c.clipped ?? null;
        if (m && m.c.clipped > 0) {
          const rd = await redesign(e.n, sc.id);
          spend(rd.spendUsd, `cut-off redesign ${sc.id}`);
          r.cost += rd.costUsd;
          A.outs[sc.id] = rd.out;
          r.cutRedesigns++;
          rec.path = 'swap, then redesign for cut-off text';
          const m2 = await measure(sc, words, rd.out);
          rec.cutAfter = m2?.c.clipped ?? null;
        }
        r.scenes[sc.id] = rec;
        continue;
      }
      const beforeBeauty = A.beauty[sc.id] ?? null;
      const changedLooks = looksOf(sc).filter((l) => !looksOf(prev.structure.scenes.find((s) => s.id === sc.id) || { states: [], elements: [] }).includes(l));
      let out = null;
      if (arm === 'redesign' || !A.outs[sc.id]) {
        out = red[sc.id].out;
        rec.path = A.outs[sc.id] ? 'redesign' : 'redesign (new scene)';
        r.cost += red[sc.id].costUsd;
        r.ms += red[sc.id].ms || 0;
      } else {
        const p = await patchCall(e.n - 1, e.n, sc, ch.kinds, A.outs[sc.id]);
        spend(p.costUsd, `patch ${sc.id}`);
        r.cost += p.costUsd;
        r.ms += p.ms;
        const ap = applyPatch(A.outs[sc.id], p.reply, sc, words);
        rec.path = 'patch';
        if (ap.refused) {
          r.refused++;
          if (ap.touchesWords) r.touchesWords++;
          rec.refused = ap.refused || p.error;
        }
        out = ap.out || A.outs[sc.id];
        if (arm === 'escalate') {
          const m = await measure(sc, words, out);
          const b = ap.out ? await beauty(sc, words, out, m, changedLooks) : null;
          if (ap.refused || failsChecks(m) || (b && beforeBeauty != null && beforeBeauty - b.overall >= 1.5)) {
            rec.path = 'patch, escalated to redesign';
            rec.escalatedBecause = ap.refused ? `refused: ${ap.refused}` : failsChecks(m) ? 'checks fail' : `beauty ${beforeBeauty.toFixed(1)} to ${b.overall.toFixed(1)}`;
            out = red[sc.id].out;
            r.cost += red[sc.id].costUsd;
            r.escalated++;
          }
        }
      }
      const m = await measure(sc, words, out);
      const b = await beauty(sc, words, out, m, changedLooks);
      Object.assign(rec, { beautyBefore: beforeBeauty, beautyAfter: b?.overall ?? null, followsLook: b?.followsLook ?? null, cut: m?.c.clipped ?? null, missing: m?.c.missing || [], foreign: m?.c.foreign || [], errors: m?.c.errors.length || 0 });
      A.outs[sc.id] = out;
      A.beauty[sc.id] = b?.overall ?? null;
      r.scenes[sc.id] = rec;
    }
    // Scenes the edit must leave alone, byte for byte; labels that must survive.
    r.identical = e.mustNotRegenerate.every((l) => !A.outs[`${talk}-${l}`] || JSON.stringify(A.outs[`${talk}-${l}`]) === JSON.stringify(before[`${talk}-${l}`]));
    const ids = new Set(cur.structure.scenes.flatMap((s) => [s.id.replace(`${talk}-`, ''), ...s.elements.map((x) => x.id)]));
    r.idsKept = e.idsStay.every((l) => ids.has(l));
    step.arms[arm] = r;
  }
  S.steps.push(step);
  save();
  const short = (a) => `${a}: ${Object.values(step.arms[a].scenes).map((x) => `${x.path}${x.beautyAfter != null ? ` ${x.beautyBefore?.toFixed(1)}->${x.beautyAfter.toFixed(1)}` : ''}`).join(', ') || 'nothing'}`;
  console.log(`edit ${e.n} ${e.kind}${e.level ? ' ' + e.level : ''} | ${ARMS.map(short).join(' | ')} | spend ${S.spend.toFixed(2)}`);
}
await browser.close();
console.log(`done, spend ${S.spend.toFixed(2)} USD`);
