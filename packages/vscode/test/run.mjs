// End-to-end tests of the extension in a real VS Code (VSCodium from the repository's pinned nixpkgs) under a virtual
// display: node test/run.mjs [name filter, | between several]. Needs `pnpm build` first. The suite (test/suite/index.cjs) runs in the
// extension host, acts through the VS Code API and reads the preview's webview through the window's DevTools
// protocol with Playwright; the models are the stub provider's (test/stub-lm), reached through vscode.lm.
// Screenshots go to .test/shots.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTests } from '@vscode/test-electron';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(root, '../..');

// VS Code, a virtual display and Playwright from the nixpkgs flake.lock pins; once built, nix answers from the store at
// once. The pin is read from the lock file rather than with --inputs-from, which needs the checkout's git directory.
const pin = JSON.parse(readFileSync(join(repo, 'flake.lock'), 'utf8')).nodes.nixpkgs.locked;
const nixpkgs = `${pin.type}:${pin.owner}/${pin.repo}/${pin.rev}`;
const nix = (...attrs) => {
  const r = spawnSync('nix', ['build', '--no-link', '--print-out-paths', ...attrs.map((a) => `${nixpkgs}#${a}`)], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`nix build failed: ${r.stderr.slice(-400)}`);
  return r.stdout.trim().split('\n');
};
const [codium, xvfb, playwright] = nix('vscodium', 'xvfb-run', 'playwright-test');

// Without a virtual display yet, run again inside one, so no window opens on the desktop.
if (!process.env.PP_XVFB) {
  const r = spawnSync(join(xvfb, 'bin/xvfb-run'), ['-a', '-s', '-screen 0 1600x1000x24', process.execPath, fileURLToPath(import.meta.url), ...process.argv.slice(2)], {
    stdio: 'inherit',
    env: { ...process.env, PP_XVFB: '1' },
  });
  process.exit(r.status ?? 1);
}

const test = join(root, '.test');
rmSync(test, { recursive: true, force: true });
const work = join(test, 'work');
// VS Code puts its IPC socket into the user data folder where no runtime folder is set, and a socket path has at most
// 107 bytes: the folder is a short one of its own.
const user = mkdtempSync(join(tmpdir(), 'pp-vsc-'));
mkdirSync(join(test, 'shots'), { recursive: true });
mkdirSync(join(user, 'User'), { recursive: true });

// The measured talk with its results, laid out as a talk folder: clocks.typ beside .powerprompt/.
const clocks = JSON.parse(readFileSync(join(repo, 'packages/web/src/fixtures/clocks.json'), 'utf8'));
const talk = join(work, 'clocks');
mkdirSync(talk, { recursive: true });
writeFileSync(join(talk, 'clocks.typ'), clocks.source);
for (const [id, result] of Object.entries(clocks.results)) {
  const m = clocks.meta[id];
  const dir = join(talk, '.powerprompt/scenes', encodeURIComponent(id));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, '0001.json'), JSON.stringify({ result, model: m.model, way: 'redesign', costUsd: m.costUsd, ms: m.wallMs, at: '2026-12-01T00:00:00Z', why: 'First design' }));
}
writeFileSync(join(talk, '.powerprompt/runs.json'), '[]');

writeFileSync(
  join(user, 'User/settings.json'),
  JSON.stringify({
    'workbench.startupEditor': 'none',
    'window.restoreWindows': 'none',
    'telemetry.telemetryLevel': 'off',
    'update.mode': 'none',
    'extensions.autoUpdate': false,
    'workbench.tips.enabled': false,
    'editor.minimap.enabled': false,
    'window.zoomLevel': 0,
    'chat.commandCenter.enabled': false,
    'git.openRepositoryInParentFolders': 'never',
  }),
);

const port = await new Promise((resolve) => {
  const s = createServer().listen(0, '127.0.0.1', () => {
    const p = s.address().port;
    s.close(() => resolve(p));
  });
});

try {
  const code = await runTests({
    // Electron itself: bin/codium is VS Code's command line launcher, which starts the window detached and exits at
    // once, so the run would end before the suite and its result could reach this process.
    vscodeExecutablePath: join(codium, 'lib/vscode/codium'),
    extensionDevelopmentPath: [root, join(root, 'test/stub-lm')],
    extensionTestsPath: join(root, 'test/suite/index.cjs'),
    extensionTestsEnv: {
      PP_CDP_PORT: String(port),
      PP_PLAYWRIGHT: join(playwright, 'lib/node_modules/playwright-core'),
      PP_TALK: join(talk, 'clocks.typ'),
      PP_SHOTS: join(test, 'shots'),
      PP_FILTER: process.argv[2] ?? '',
      // Claude Code is off unless a test points it at the stand-in program.
      POWERPROMPT_CLAUDE: 'none',
      PP_STUB_CLAUDE: join(root, 'test/stub-claude/claude'),
    },
    launchArgs: [work, `--user-data-dir=${user}`, `--extensions-dir=${join(user, 'extensions')}`, `--remote-debugging-port=${port}`, '--disable-gpu', '--window-size=1600,1000', ...(process.env.PP_VERBOSE ? ['--verbose'] : [])],
  });
  rmSync(user, { recursive: true, force: true });
  // VS Code ends with 0 when its window closes, also when the suite never ran: only a finished suite counts.
  const results = join(test, 'shots/results.json');
  if (!existsSync(results)) {
    console.error('VS Code ended before the suite finished; its log: .test/shots/log.txt');
    process.exit(1);
  }
  process.exit(code);
} catch (e) {
  rmSync(user, { recursive: true, force: true });
  console.error('the tests did not pass:', e.message ?? e);
  process.exit(1);
}
