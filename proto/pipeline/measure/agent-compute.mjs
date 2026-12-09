// The agent's script runner, run as `node compute.mjs <file.js>` in its working
// directory: the file's code runs as the body of a function inside a Web Worker in
// headless Chromium, with no DOM, every network request refused and a 2 s limit, and the
// value it returns is printed as JSON. This is the same sandbox the product gives model
// code inside its preview, so no model code runs on the machine itself.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const LIMIT_MS = 2000;
const MAX_OUT = 1_000_000;
const file = process.argv[2];
// `--write out.json`: the script returns the whole render ({steps, html, css, js, libs}) and
// the runner writes it, so a render built by code needs no file access in the sandbox.
const wi = process.argv.indexOf('--write');
const writeTo = wi > 0 ? process.argv[wi + 1] : null;
if (!file || (wi > 0 && writeTo !== 'out.json')) {
  console.log(JSON.stringify({ error: 'usage: node compute.mjs <file.js> [--write out.json]' }));
  process.exit(0);
}

// Calls are counted in the working directory, so a run's record shows whether the agent used the runner.
if (!process.env.PP_COMPUTE_COUNTED && file) {
  const { existsSync, writeFileSync } = await import('node:fs');
  const f = join(process.cwd(), '.computes');
  writeFileSync(f, String((existsSync(f) ? Number(readFileSync(f, 'utf8')) : 0) + 1));
}

// With PP_RENDER_HOST set, the browser runs on that host, like the renders.
// Only with PP_RENDER_VIA_REMOTE set: remote-run copies the whole checkout on every call,
// which costs minutes once results pile up, so the local browser is the default.
if (process.env.PP_RENDER_HOST && process.env.PP_RENDER_VIA_REMOTE) {
  const r = spawnSync('remote-run', ['--host', process.env.PP_RENDER_HOST, '--', 'bash', '-c', `nix shell nixpkgs#chromium nixpkgs#nodejs -c env PP_RENDER_HOST= PP_COMPUTE_COUNTED=1 node compute.mjs ${JSON.stringify(file)}`], { stdio: ['ignore', 'inherit', 'pipe'], encoding: 'utf8' });
  if (r.status !== 0) console.log(JSON.stringify({ error: 'compute host failed', detail: String(r.stderr || '').split('\n').filter((l) => !/^copying|^remote-run:|nix\/store|Git tree|flake/.test(l)).slice(-4).join(' ') }));
  process.exit(0);
}

let code;
try {
  code = readFileSync(join(process.cwd(), file), 'utf8');
} catch (e) {
  console.log(JSON.stringify({ error: `cannot read ${file}: ${e.message}` }));
  process.exit(0);
}
const { chromium } = await import('playwright-core');
const { chromePath } = await import('./chrome.mjs');
const exe = chromePath();
const browser = await chromium.launch({ executablePath: exe });
const ctx = await browser.newContext();
await ctx.route('**/*', (r) => r.abort());
const page = await ctx.newPage();
const t0 = Date.now();
const res = await page.evaluate(
  ({ code, limit }) =>
    new Promise((resolve) => {
      const src = `onmessage = () => { try { const v = (function () {\n${code}\n})(); postMessage({ ok: true, json: JSON.stringify(v) }); } catch (e) { postMessage({ ok: false, error: String(e && e.message || e) }); } };`;
      const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      const timer = setTimeout(() => {
        w.terminate();
        resolve({ ok: false, error: `time limit of ${limit} ms reached` });
      }, limit);
      w.onmessage = (e) => {
        clearTimeout(timer);
        w.terminate();
        resolve(e.data);
      };
      w.onerror = (e) => {
        clearTimeout(timer);
        w.terminate();
        resolve({ ok: false, error: String(e.message || 'worker error') });
      };
      w.postMessage(0);
    }),
  { code, limit: LIMIT_MS },
);
await browser.close();
if (!res.ok) console.log(JSON.stringify({ error: res.error, ms: Date.now() - t0 }));
else if ((res.json || '').length > MAX_OUT) console.log(JSON.stringify({ error: `result larger than ${MAX_OUT} characters; return less`, ms: Date.now() - t0 }));
else if (writeTo) {
  let v = null;
  try {
    v = JSON.parse(res.json);
  } catch {}
  if (!v || typeof v !== 'object' || typeof v.html !== 'string' || typeof v.css !== 'string') console.log(JSON.stringify({ error: 'with --write the script must return {steps, html, css, js, libs}', ms: Date.now() - t0 }));
  else {
    const { writeFileSync } = await import('node:fs');
    writeFileSync(join(process.cwd(), 'out.json'), JSON.stringify(v, null, 1));
    console.log(JSON.stringify({ ms: Date.now() - t0, wrote: 'out.json', bytes: res.json.length }));
  }
} else console.log(`{"ms":${Date.now() - t0},"result":${res.json ?? 'null'}}`);
