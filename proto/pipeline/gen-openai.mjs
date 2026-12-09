// One-shot renders through an OpenAI-compatible endpoint, with the same prompts as
// generate.mjs, written to the same run format.
//   CLIPROXY_URL=<base url> CLIPROXY_API_KEY=<key> node gen-openai.mjs <c|c-free> <model> [scene...]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
// --runs N repeats each scene N times (files <scene>-r<k>.json), to show the spread.
const ri = args.indexOf('--runs');
const RUNS = ri >= 0 ? Number(args.splice(ri, 2)[1]) : 1;
const [variant, model, ...only] = args;
const read = (p) => readFileSync(join(root, p), 'utf8');
const system = read('prompts/common.md') + read(`prompts/${variant}.md`);
import { scenes as SCENES, runsDir, forModel } from './data.mjs';
if (!process.env.CLIPROXY_URL || !process.env.CLIPROXY_API_KEY) {
  console.error('set CLIPROXY_URL (base URL of the endpoint) and CLIPROXY_API_KEY');
  process.exit(2);
}
const url = process.env.CLIPROXY_URL.replace(/\/$/, '') + '/v1/chat/completions';
const key = process.env.CLIPROXY_API_KEY;

function parseOut(text) {
  if (!text) return { error: 'empty reply' };
  const s = text.replace(/^```(?:json)?\s*/m, '').replace(/```\s*$/m, '');
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a < 0 || b < a) return { error: 'no JSON object in reply' };
  try {
    return { out: JSON.parse(s.slice(a, b + 1)) };
  } catch (e) {
    return { error: 'invalid JSON: ' + e.message };
  }
}

for (let k = 1; k <= RUNS; k++) for (const scene of SCENES.filter((s) => !only.length || only.includes(s.id))) {
  const t0 = Date.now();
  let j = {};
  let err = null;
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
      // JSON mode: without it a model may write JavaScript template literals instead of JSON strings.
      body: JSON.stringify({ model, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: system }, { role: 'user', content: `Scene:\n${JSON.stringify(forModel(scene), null, 1)}\n` }] }),
      signal: AbortSignal.timeout(10 * 60 * 1000),
    });
    j = await r.json();
    if (!r.ok) err = `http ${r.status}: ${JSON.stringify(j).slice(0, 300)}`;
  } catch (e) {
    err = String(e.message || e);
  }
  const text = j.choices?.[0]?.message?.content;
  const p = err ? { error: err } : parseOut(text);
  const u = j.usage || {};
  const cached = u.prompt_tokens_details?.cached_tokens || 0;
  const run = {
    variant,
    model,
    scene: scene.id,
    rep: k,
    out: p.out || null,
    parseError: p.error || null,
    wallMs: Date.now() - t0,
    usage: { input: (u.prompt_tokens || 0) - cached, cacheCreate: 0, cacheRead: cached, output: u.completion_tokens || 0 },
    costUsd: null,
    turns: 1,
    renders: 0,
    raw: text,
  };
  const dest = join(runsDir, variant, model, `${scene.id}-r${k}.json`);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, JSON.stringify(run, null, 1));
  console.log(variant, model, scene.id, `r${k}`, run.parseError || 'ok', `${(run.wallMs / 1000).toFixed(1)} s`, `in ${u.prompt_tokens} out ${u.completion_tokens}`);
}
