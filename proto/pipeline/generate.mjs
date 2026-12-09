// Generates one render per variant x model x scene through the Claude Code CLI on
// the user's subscription, writing runs/<variant>/<model>/<scene>.json with the
// parsed output, wall time, tokens and cost.
//   node generate.mjs <variant> <model> [scene...]     variant: c | c-free | c-tools
// The system prompt (common rules + variant contract) is the same on every call of
// a variant, and the scene comes last, so calls after the first read the prefix from
// the cache. Scenes of one variant and model run one after another for that reason.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
// --runs N repeats each scene N times (files <scene>-r<k>.json), to show the spread.
const ri = args.indexOf('--runs');
const RUNS = ri >= 0 ? Number(args.splice(ri, 2)[1]) : 1;
const [variant, model, ...only] = args;
if (!['c', 'c-free', 'c-tools'].includes(variant) || !model) {
  console.error('usage: node generate.mjs c|c-free|c-tools <model> [scene...]');
  process.exit(2);
}
import { scenes as SCENES, runsDir, forModel, DATA } from './data.mjs';
const read = (p) => readFileSync(join(root, p), 'utf8');
const system = (v) => read('prompts/common.md') + read(`prompts/${v}.md`);
const userPrompt = (scene) => `Scene:\n${JSON.stringify(forModel(scene), null, 1)}\n`;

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

function claude(args, cwd, timeoutMs) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const p = spawn('claude', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    // A hung call ends with its whole process group, never only the CLI itself.
    const timer = setTimeout(() => {
      try {
        process.kill(-p.pid, 'SIGTERM');
      } catch {}
    }, timeoutMs);
    p.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, out, err, wallMs: Date.now() - t0 });
    });
  });
}

const BASE = ['-p', '--model', model, '--output-format', 'json', '--strict-mcp-config', '--setting-sources', '', '--no-session-persistence', '--disable-slash-commands'];

async function one(scene, k) {
  const dest = join(runsDir, variant, model, `${scene.id}-r${k}.json`);
  mkdirSync(dirname(dest), { recursive: true });
  let r;
  let out;
  let parseError;
  if (variant === 'c-tools') {
    const work = join(root, 'work/agents', DATA, variant, model, `${scene.id}-r${k}`);
    rmSync(work, { recursive: true, force: true });
    mkdirSync(work, { recursive: true });
    writeFileSync(join(work, 'scene.json'), JSON.stringify(forModel(scene), null, 1));
    // The tool renders this data set's scene with the real words; the agent never gets them as text.
    writeFileSync(join(work, 'render.mjs'), `process.env.PP_DATA = ${JSON.stringify(DATA)};
process.env.PP_SCENE = ${JSON.stringify(scene.id)};
await import(${JSON.stringify(relative(work, join(root, 'measure/agent-render.mjs')))});
`);
    const args = [...BASE, '--system-prompt', system(variant), '--tools', 'Bash,Read,Write,Edit', '--allowedTools', 'Bash(node render.mjs)', 'Read', 'Write', 'Edit', '--max-turns', '40', userPrompt(scene) + '\nThe scene is also in scene.json. Write out.json, render, look, fix, at most 5 renders.'];
    r = await claude(args, work, 20 * 60 * 1000);
    const f = join(work, 'out.json');
    if (existsSync(f)) {
      const p = parseOut(readFileSync(f, 'utf8'));
      out = p.out;
      parseError = p.error;
    } else parseError = 'agent wrote no out.json';
    r.renders = existsSync(join(work, '.renders')) ? Number(readFileSync(join(work, '.renders'), 'utf8')) : 0;
  } else {
    const work = join(root, 'work', 'empty');
    mkdirSync(work, { recursive: true });
    const args = [...BASE, '--tools', '', '--system-prompt', system(variant), userPrompt(scene)];
    r = await claude(args, work, 10 * 60 * 1000);
  }
  let j = {};
  try {
    j = JSON.parse(r.out);
  } catch {
    j = { is_error: true, result: r.out.slice(0, 2000) + r.err.slice(0, 2000) };
  }
  if (variant !== 'c-tools') {
    const p = parseOut(j.result);
    out = p.out;
    parseError = p.error;
  }
  const u = j.usage || {};
  const run = {
    variant,
    model,
    scene: scene.id,
    rep: k,
    out: out || null,
    parseError: j.is_error ? 'cli error: ' + String(j.result).slice(0, 300) : parseError || null,
    wallMs: r.wallMs,
    usage: { input: u.input_tokens || 0, cacheCreate: u.cache_creation_input_tokens || 0, cacheRead: u.cache_read_input_tokens || 0, output: u.output_tokens || 0 },
    costUsd: j.total_cost_usd ?? null,
    turns: j.num_turns ?? 1,
    renders: r.renders ?? 0,
    raw: j.result,
  };
  writeFileSync(dest, JSON.stringify(run, null, 1));
  console.log(variant, model, scene.id, `r${k}`, run.parseError || 'ok', `${(r.wallMs / 1000).toFixed(1)} s`, `in ${run.usage.input + run.usage.cacheCreate + run.usage.cacheRead} out ${run.usage.output}`, `turns ${run.turns}`, `renders ${run.renders}`);
}

for (let k = 1; k <= RUNS; k++) for (const scene of SCENES.filter((s) => !only.length || only.includes(s.id))) await one(scene, k);
