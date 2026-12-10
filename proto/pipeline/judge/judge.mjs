// Beauty judge: each judge model scores one subject (a scene's state screenshots plus
// its look text) on fixed criteria, alone, never seeing another judge's scores.
//   node judge/judge.mjs [--judges sonnet,haiku,opus,gpt-6.2-sol] <subject dir>...
// A subject dir holds subject.json {id, looks[], shots[]} and the shots; the verdict
// goes to judge-<judge>.json beside it and is reused when present.
// Claude judges run through the Claude Code CLI on the subscription; any other model
// runs against the OpenAI-compatible endpoint in CLIPROXY_URL with CLIPROXY_API_KEY.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { spawn } from 'node:child_process';

export const CRITERIA = ['composition', 'typography', 'hierarchy', 'motion', 'followsLook', 'notGeneric'];
const CLAUDE = { sonnet: 'claude-sonnet-5-5', haiku: 'claude-haiku-5-5', opus: 'claude-opus-5-5' };

// Same text on every call, so the prefix is cached; the subject comes last.
export const RUBRIC = `You judge the visual design of one scene of a talk, shown as screenshots of its states in order
(state 1, 2, ...; a click moves from one state to the next). You also get the author's look instructions for the
scene. Score what is on screen, not effort or intent. Be strict: most scenes made by tools are average.

Criteria, each an integer 1 to 10:
- composition: use of the frame, balance, alignment, spacing, nothing cramped, cut off or floating.
- typography: type choice, size contrast, weight, line length, spacing; text never cut off, overlapping or showing
  markup syntax.
- hierarchy: the eye knows what to read first; emphasis where the content needs it.
- motion: what the sequence of states implies. Purposeful change between states (things transform, build, move to
  carry meaning) scores high; nothing changing, random changes, or swaps that read as plain fades score low. A
  scene is judged on what it asks for: when it has a single state and its look asks for no motion, motion is
  null (not applicable) and stays out of the score; a single state whose look does ask for motion scores low.
- followsLook: how fully and how strongly every look instruction is visible; an instruction toned down or missing
  lowers this.
- notGeneric: absence of the generic AI look (default dark-navy-with-glow template, gradient text, everything
  centred, eyebrow labels, emoji, stock card grids, timid default sizes). A distinct, intentional look scores high.

Scale: 1-3 broken or amateur; 4-6 competent but template-like; 7-8 the work of a good designer; 9-10 the best talks
you know.

Reply with one JSON object and nothing else:
{"composition": n, "typography": n, "hierarchy": n, "motion": n or null, "followsLook": n, "notGeneric": n,
 "note": "at most 25 words: the main reason"}`;

// The in-loop critic of the agent variant: the same criteria plus three fixes. It is a
// separate call from the final scoring judge, which never sees the critiques.
export const CRITIC = RUBRIC.replace('Reply with one JSON object and nothing else:', 'Also give exactly three concrete fixes, each one change a designer would make next (what, where, how). A fix never adds, removes or rewords text: the author owns every word on screen. Fonts available: system-ui, DejaVu Sans, DejaVu Serif, DejaVu Sans Mono.\n\nReply with one JSON object and nothing else:').replace('"note": "at most 25 words: the main reason"}', '"note": "at most 25 words: the main reason", "fixes": ["...", "...", "..."]}');

// The reply shape, enforced where the model API supports it, so no criterion goes missing.
export const SCHEMA = {
  type: 'object',
  properties: {
    composition: { type: 'integer', minimum: 1, maximum: 10 },
    typography: { type: 'integer', minimum: 1, maximum: 10 },
    hierarchy: { type: 'integer', minimum: 1, maximum: 10 },
    motion: { type: ['integer', 'null'], minimum: 1, maximum: 10 },
    followsLook: { type: 'integer', minimum: 1, maximum: 10 },
    notGeneric: { type: 'integer', minimum: 1, maximum: 10 },
    note: { type: 'string' },
  },
  required: ['composition', 'typography', 'hierarchy', 'motion', 'followsLook', 'notGeneric', 'note'],
  additionalProperties: false,
};

const mime = (f) => ({ '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' })[extname(f).toLowerCase()];

// A verdict needs every criterion; only motion may be null, and the overall score is
// the mean of the criteria that apply.
function verdictOf(j) {
  if (!j || !CRITERIA.every((c) => Number.isFinite(j[c]) || (c === 'motion' && j[c] === null))) return null;
  const used = CRITERIA.filter((c) => Number.isFinite(j[c]));
  return { ...j, overall: used.reduce((x, c) => x + j[c], 0) / used.length };
}

function parse(text) {
  const s = String(text || '');
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a < 0 || b < a) return null;
  try {
    return verdictOf(JSON.parse(s.slice(a, b + 1)));
  } catch {
    return null;
  }
}

function userText(sub) {
  return `Look instructions:\n${sub.looks.map((l) => '- ' + l).join('\n') || '- (none)'}\n\n${sub.shots.length} state screenshot(s) follow in order.`;
}

function run(cmd, args, input, timeoutMs) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const p = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'], detached: true });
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
    p.stdin.end(input);
  });
}

export const CRITIC_SCHEMA = () => ({ ...SCHEMA, properties: { ...SCHEMA.properties, fixes: { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 3 } }, required: [...SCHEMA.required, 'fixes'] });

export async function claudeJudge(model, sub, dir, rubric = RUBRIC, schema = SCHEMA) {
  const content = [{ type: 'text', text: userText(sub) }];
  for (const f of sub.shots) content.push({ type: 'image', source: { type: 'base64', media_type: mime(f), data: readFileSync(join(dir, f)).toString('base64') } });
  const msg = JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n';
  const args = ['-p', '--model', model, '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--no-session-persistence', '--disable-slash-commands', '--system-prompt', rubric, '--json-schema', JSON.stringify(schema)];
  const r = await run('claude', args, msg, 5 * 60 * 1000);
  const result = r.out
    .split('\n')
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .find((e) => e && e.type === 'result');
  if (!result) return { error: `no result (exit ${r.code}): ${r.err.slice(0, 300)}`, ms: r.ms };
  if (result.is_error) return { error: String(result.result).slice(0, 300), ms: r.ms };
  const u = result.usage || {};
  return { verdict: verdictOf(result.structured_output) || parse(result.result), raw: result.structured_output ? JSON.stringify(result.structured_output) : result.result, ms: r.ms, tokens: { in: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0), out: u.output_tokens || 0 }, costUsd: result.total_cost_usd };
}

async function openaiJudge(model, sub, dir) {
  if (!process.env.CLIPROXY_URL || !process.env.CLIPROXY_API_KEY) return { error: 'CLIPROXY_URL and CLIPROXY_API_KEY not set' };
  const content = [{ type: 'text', text: userText(sub) }];
  for (const f of sub.shots) content.push({ type: 'image_url', image_url: { url: `data:${mime(f)};base64,${readFileSync(join(dir, f)).toString('base64')}` } });
  const t0 = Date.now();
  try {
    const r = await fetch(process.env.CLIPROXY_URL.replace(/\/$/, '') + '/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + process.env.CLIPROXY_API_KEY },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: RUBRIC }, { role: 'user', content }], response_format: { type: 'json_schema', json_schema: { name: 'verdict', schema: SCHEMA } } }),
      signal: AbortSignal.timeout(5 * 60 * 1000),
    });
    const j = await r.json();
    if (!r.ok) return { error: `http ${r.status}: ${JSON.stringify(j).slice(0, 300)}`, ms: Date.now() - t0 };
    const text = j.choices?.[0]?.message?.content;
    return { verdict: parse(text), raw: text, ms: Date.now() - t0, tokens: { in: j.usage?.prompt_tokens || 0, out: j.usage?.completion_tokens || 0 } };
  } catch (e) {
    return { error: String(e.message || e), ms: Date.now() - t0 };
  }
}

export async function judge(name, dir) {
  const f = join(dir, `judge-${name}.json`);
  if (existsSync(f)) {
    const old = JSON.parse(readFileSync(f, 'utf8'));
    if (old.verdict) return old;
  }
  const sub = JSON.parse(readFileSync(join(dir, 'subject.json'), 'utf8'));
  // Claude judges run through the CLI; every other model through the endpoint.
  const r = CLAUDE[name] || name.startsWith('claude') ? await claudeJudge(CLAUDE[name] || name, sub, dir) : await openaiJudge(name, sub, dir);
  const rec = { judge: name, subject: sub.id, ...r };
  writeFileSync(f, JSON.stringify(rec, null, 1));
  return rec;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const ji = args.indexOf('--judges');
  const judges = ji >= 0 ? args.splice(ji, 2)[1].split(',') : ['sonnet', 'haiku', 'opus'];
  // No subject means the export before it found no measured run: that is a failed step, not an empty verdict.
  if (!args.length) {
    console.error('judge: no subject dirs given');
    process.exit(2);
  }
  let errors = 0;
  // Judges run side by side; the subjects of one judge one after another, for its cache.
  await Promise.all(
    judges.map(async (j) => {
      for (const d of args) {
        const r = await judge(j, d);
        if (!r.verdict) errors++;
        console.log(j, d.split('/').slice(-3).join('/'), r.verdict ? r.verdict.overall.toFixed(1) : 'ERROR ' + (r.error || 'unparsed reply'));
      }
    }),
  );
  if (errors) process.exitCode = 1;
}
