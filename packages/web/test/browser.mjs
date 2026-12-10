// Runs a browser job with Playwright and its browsers from the Nix store, the way these hosts provide them:
//   node test/browser.mjs e2e [playwright args]     the inputs of spec/ui.yaml (test/e2e)
//   node test/browser.mjs layout                    the layout check at 390, 1100 and 1680 wide, light and dark
//   node test/browser.mjs shots <out> [name=query]  screenshots beside the mock's frames
//   node test/browser.mjs trace [out.json]          where a cursor move's time goes, from a Chromium trace
//   node test/browser.mjs run <script> [args]       any script of this package with Playwright on NODE_PATH
//   node test/browser.mjs all [playwright args]     builds the player and the client first, then e2e
//   node test/browser.mjs <job> --build ...         any job after building first
// Each other job needs `pnpm build` first; NODE_PATH and PLAYWRIGHT_BROWSERS_PATH already set are kept.
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// Playwright and its browsers from the repository's pinned nixpkgs, so the browsers' revision is always the one
// @playwright/test expects; once built, nix answers from the store at once. Scanning /nix/store instead paired
// whichever copies of each a host happened to hold, sorted by hash.
function playwright() {
  const r = spawnSync('nix', ['build', '--no-link', '--print-out-paths', '--inputs-from', join(here, '../../..'), 'nixpkgs#playwright-test', 'nixpkgs#playwright-driver.browsers'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`nix build of playwright failed: ${r.stderr.slice(-300)}`);
  const [t, b] = r.stdout.trim().split('\n');
  return { test: t, browsers: b };
}
const pw = process.env.NODE_PATH && process.env.PLAYWRIGHT_BROWSERS_PATH ? null : playwright();
const env = {
  ...process.env,
  NODE_PATH: process.env.NODE_PATH || join(pw.test, 'lib/node_modules'),
  PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH || pw.browsers,
};
let [job, ...args] = process.argv.slice(2);
// --build (any job): builds the player and the client first.
const build = args.includes('--build') || job === 'all';
args = args.filter((a) => a !== '--build');
if (build) {
  const pnpm = (cwd, ...a) => {
    const r = spawnSync('pnpm', a, { stdio: 'inherit', env, cwd });
    if (r.status !== 0) process.exit(r.status ?? 1);
  };
  pnpm(join(here, '../../player'), 'build');
  pnpm(join(here, '..'), 'build');
  if (job === 'all') job = 'e2e';
}
const run = (cmd, cwd = join(here, '..')) => process.exit(spawnSync(process.execPath, cmd, { stdio: 'inherit', env, cwd }).status ?? 1);
// Timed tests run alone after the rest, so other workers do not load the host while they measure.
if (job === 'e2e' && !process.env.PP_E2E_PORT) {
  env.PP_E2E_PORT = String(
    await new Promise((resolve) => {
      const srv = createServer().listen(0, '127.0.0.1', () => {
        const { port } = srv.address();
        srv.close(() => resolve(port));
      });
    }),
  );
}
if (job === 'e2e') {
  const cli = [join(env.NODE_PATH, '@playwright/test/cli.js'), 'test', '-c', 'playwright.config.ts'];
  const opts = { stdio: 'inherit', env, cwd: join(here, 'e2e') };
  const a = spawnSync(process.execPath, [...cli, '--grep-invert', '@timing', ...args], opts).status;
  const b = spawnSync(process.execPath, [...cli, '--grep', '@timing', '--workers=1', ...args], opts).status;
  process.exit(a || b || 0);
}
if (job === 'layout') run([join(here, 'layout-check.mjs'), join(here, 'layout.config.mjs'), args[0] ?? 'layout-out']);
else if (job === 'selftest') run([join(here, 'layout-check.mjs'), '--selftest', args[0] ?? 'layout-out/selftest']);
else if (job === 'shots') run([join(here, 'shots.mjs'), ...args]);
else if (job === 'trace') run([join(here, 'trace-move.mjs'), ...args]);
else if (job === 'run') run([join(here, '..', args[0]), ...args.slice(1)]);
else {
  console.error('usage: node test/browser.mjs e2e|layout|selftest|shots|trace|run [args]');
  process.exit(2);
}
