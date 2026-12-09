// Asks a model for a measurable check per look instruction, with a known-good and a
// known-bad render of the scene. Writes work/derive/<model>/<look id>.json.
//   node derive/derive.mjs <model> [look id...]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [model, ...only] = process.argv.slice(2);
import { scenes as SCENES, scene as sceneOf, deriveDir, forModel } from '../data.mjs';
const SYSTEM = readFileSync(join(root, 'derive/schema.md'), 'utf8');

// Every look of the source, with what it is attached to.
export function looks() {
  const out = [];
  for (const sc of SCENES) {
    if (sc.look) out.push({ id: `${sc.id}.scene`, scene: sc.id, target: 'the whole scene', look: sc.look });
    sc.states.forEach((s, i) => s.look && out.push({ id: `${sc.id}.state${i + 1}`, scene: sc.id, target: `state ${i + 1} (step ${i})`, look: s.look }));
    for (const e of sc.elements) if (e.look) out.push({ id: e.id.startsWith(sc.id) ? e.id : `${sc.id}.${e.id}`, element: e.id, scene: sc.id, target: `element ${e.id}`, look: e.look });
  }
  return out;
}

function claude(args) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const p = spawn('claude', args, { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    const timer = setTimeout(() => {
      try {
        process.kill(-p.pid, 'SIGTERM');
      } catch {}
    }, 10 * 60 * 1000);
    p.on('close', () => {
      clearTimeout(timer);
      resolve({ out, ms: Date.now() - t0 });
    });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync(join(deriveDir, model), { recursive: true });
  for (const L of looks().filter((l) => !only.length || only.includes(l.id))) {
    const dest = join(deriveDir, model, L.id.replace(/[^\w.-]/g, '_') + '.json');
    if (existsSync(dest)) continue;
    const scene = sceneOf(L.scene);
    const prompt = `Scene:\n${JSON.stringify(forModel(scene), null, 1)}\n\nLook instruction on ${L.target}: "${L.look}"\n`;
    const r = await claude(['-p', '--model', model, '--output-format', 'json', '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--no-session-persistence', '--disable-slash-commands', '--system-prompt', SYSTEM, prompt]);
    let j = {};
    try {
      j = JSON.parse(r.out);
    } catch {}
    let d = null;
    const t = String(j.result || '');
    try {
      d = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
    } catch {}
    const u = j.usage || {};
    writeFileSync(dest, JSON.stringify({ ...L, model, derived: d, error: d ? null : String(j.result || r.out).slice(0, 400), ms: r.ms, tokens: { in: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0), out: u.output_tokens || 0 } }, null, 1));
    console.log(L.id, d ? 'ok' : 'unparsed', `${(r.ms / 1000).toFixed(0)} s`);
  }
}
