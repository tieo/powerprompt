// Generates one render per variant x model x scene through the Claude Code CLI on
// the user's subscription, writing runs/<variant>/<model>/<scene>.json with the
// parsed output, wall time, tokens and cost.
//   node generate.mjs <variant> <model> [scene...]     variant: c | c-free | c-tools
// The system prompt (common rules + variant contract) is the same on every call of
// a variant, and the scene comes last, so calls after the first read the prefix from
// the cache. Scenes of one variant and model run one after another for that reason.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync, copyFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
// --runs N repeats each scene N times (files <scene>-r<k>.json), to show the spread.
const ri = args.indexOf('--runs');
const RUNS = ri >= 0 ? Number(args.splice(ri, 2)[1]) : 1;
const [variant, model, ...only] = args;
// Agent variants: plain c-tools and c-tools with round-3 add-ons (concept first,
// references with a style bible, an in-loop critic), alone or all together.
const ADDONS = { 'c-tools': [], 'c-tools-concept': ['concept'], 'c-tools-refs': ['refs'], 'c-tools-judge': ['judge'], 'c-tools-all': ['concept', 'refs', 'judge'] };
const agent = variant in ADDONS;
if (!['c', 'c-free', ...Object.keys(ADDONS)].includes(variant) || !model) {
  console.error('usage: node generate.mjs c|c-free|c-tools <model> [scene...]');
  process.exit(2);
}
import { scenes as SCENES, runsDir, forModel, DATA } from './data.mjs';
const read = (p) => readFileSync(join(root, p), 'utf8');
const system = (v) => read('prompts/common.md') + (v in ADDONS ? read('prompts/c-tools.md') + ADDONS[v].map((a) => read(`prompts/addon-${a}.md`)).join('') : read(`prompts/${v}.md`));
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

function claude(args, cwd, timeoutMs, env = process.env) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const p = spawn('claude', args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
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
  if (agent) {
    const work = join(root, 'work/agents', DATA, variant, model, `${scene.id}-r${k}`);
    rmSync(work, { recursive: true, force: true });
    mkdirSync(work, { recursive: true });
    writeFileSync(join(work, 'scene.json'), JSON.stringify(forModel(scene), null, 1));
    // The tool renders this data set's scene with the real words; the agent never gets them as text.
    writeFileSync(join(work, 'render.mjs'), `process.env.PP_DATA = ${JSON.stringify(DATA)};
process.env.PP_SCENE = ${JSON.stringify(scene.id)};${process.env.PP_DATA_FILE ? `\nprocess.env.PP_DATA_FILE = ${JSON.stringify(process.env.PP_DATA_FILE)};` : ''}
await import(${JSON.stringify(relative(work, join(root, 'measure/agent-render.mjs')))});
`);
    writeFileSync(join(work, 'compute.mjs'), `await import(${JSON.stringify(relative(work, join(root, 'measure/agent-compute.mjs')))});\n`);
    const add = ADDONS[variant];
    if (add.includes('concept')) {
      // The scene ideas of the reference collection, for the concepts to draw on.
      const refsMd = readFileSync(join(root, '../../bench/references.md'), 'utf8');
      writeFileSync(join(work, 'ideas.md'), refsMd.slice(refsMd.indexOf('## Scene ideas'), refsMd.indexOf('## Strongest references')));
    }
    if (add.includes('refs')) {
      // The judge's known-good scenes: one screenshot each, the animated one twice.
      mkdirSync(join(work, 'refs'), { recursive: true });
      const calib = join(root, 'work/calib');
      for (const d of readdirSync(calib).filter((d) => d.startsWith('good-')))
        for (const f of readdirSync(join(calib, d)).filter((f) => /^step-[01]\.(png|jpg)$/.test(f))) copyFileSync(join(calib, d, f), join(work, 'refs', `${d.slice(5)}-${f}`));
    }
    const args = [...BASE, '--system-prompt', system(variant), '--tools', 'Bash,Read,Write,Edit', '--allowedTools', 'Bash(node render.mjs)', 'Bash(node compute.mjs:*)', 'Read', 'Write', 'Edit', '--max-turns', '40', userPrompt(scene) + '\nThe scene is also in scene.json. Write out.json, render, look, fix, at most 5 renders.'];
    const env = add.includes('judge') ? { ...process.env, PP_CRITIC: 'opus' } : process.env;
    r = await claude(args, work, 30 * 60 * 1000, env);
    const f = join(work, 'out.json');
    if (existsSync(f)) {
      const p = parseOut(readFileSync(f, 'utf8'));
      out = p.out;
      parseError = p.error;
    } else parseError = 'agent wrote no out.json';
    r.renders = existsSync(join(work, '.renders')) ? Number(readFileSync(join(work, '.renders'), 'utf8')) : 0;
    r.computes = existsSync(join(work, '.computes')) ? Number(readFileSync(join(work, '.computes'), 'utf8')) : 0;
    // The critic's calls are billed apart from the agent's; their scores are kept to
    // compare with the final judge.
    r.critiques = readdirSync(work).filter((f) => /^critique-\d+\.json$/.test(f)).sort((a, b) => parseInt(a.slice(9)) - parseInt(b.slice(9))).map((f) => JSON.parse(readFileSync(join(work, f), 'utf8')));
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
  if (!agent) {
    const p = parseOut(j.result);
    out = p.out;
    parseError = p.error;
  }
  // `usage` holds the last API call only (after a compaction that is one turn), while
  // `modelUsage` sums the whole session per model, so tokens come from there.
  const mu = Object.values(j.modelUsage || {});
  const u = mu.length
    ? { input_tokens: mu.reduce((a, m) => a + (m.inputTokens || 0), 0), cache_creation_input_tokens: mu.reduce((a, m) => a + (m.cacheCreationInputTokens || 0), 0), cache_read_input_tokens: mu.reduce((a, m) => a + (m.cacheReadInputTokens || 0), 0), output_tokens: mu.reduce((a, m) => a + (m.outputTokens || 0), 0) }
    : j.usage || {};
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
    computes: r.computes ?? 0,
    critic: r.critiques ? { calls: r.critiques.length, costUsd: r.critiques.reduce((a, c) => a + (c.costUsd || 0), 0), overall: r.critiques.map((c) => c.verdict?.overall ?? null) } : null,
    raw: j.result,
  };
  writeFileSync(dest, JSON.stringify(run, null, 1));
  console.log(variant, model, scene.id, `r${k}`, run.parseError || 'ok', `${(r.wallMs / 1000).toFixed(1)} s`, `in ${run.usage.input + run.usage.cacheCreate + run.usage.cacheRead} out ${run.usage.output}`, `turns ${run.turns}`, `renders ${run.renders}`);
  return run;
}

// A usage limit or a missing sign-in ends the loop: every scene after it would only record the same refusal,
// and the exit code says so, since a run file with a cli error is no result.
let failed = 0;
outer: for (let k = 1; k <= RUNS; k++)
  for (const scene of SCENES.filter((s) => !only.length || only.includes(s.id))) {
    const run = await one(scene, k);
    if (run.parseError?.startsWith('cli error')) failed++;
    if (/hit your .*limit|not logged in/i.test(run.parseError || '')) {
      console.error(`stopped: ${run.parseError}`);
      break outer;
    }
  }
if (failed) process.exitCode = 1;
