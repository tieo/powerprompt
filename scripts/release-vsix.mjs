// Publishes the current VS Code extension build as the `latest` GitHub release asset INSTALL.md points an agent at:
// node scripts/release-vsix.mjs (run from a checkout of the commit to publish; needs nix and an authenticated gh).
import { spawnSync } from 'node:child_process';

const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'] });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed`);
  return r.stdout.trim();
};

const out = run('nix', ['build', '.#vscode-extension', '--no-link', '--print-out-paths']);
const asset = `${out}/powerprompt.vsix`;
const repo = 'tieo/powerprompt';
const exists = spawnSync('gh', ['release', 'view', 'latest', '--repo', repo], { stdio: 'ignore' }).status === 0;
if (exists) run('gh', ['release', 'upload', 'latest', asset, '--repo', repo, '--clobber']);
else run('gh', ['release', 'create', 'latest', asset, '--repo', repo, '--title', 'Latest build', '--notes', 'The current VS Code extension build. Install steps: INSTALL.md in the repository.', '--target', 'main']);
console.log(`published ${asset}`);
