// Builds the extension: dist/extension.js (the extension host's side), and media/ (the client's webview page from
// packages/web in its vscode mode, with the player's frame as a file of its own), everything the .vsix ships.
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const web = join(root, '../web');

const r = spawnSync('pnpm', ['run', 'build:vscode'], { cwd: web, stdio: 'inherit' });
if (r.status !== 0) process.exit(r.status ?? 1);
rmSync(join(root, 'media'), { recursive: true, force: true });
cpSync(join(web, 'dist-vscode'), join(root, 'media'), { recursive: true });
// vsce takes the license from the package's folder.
cpSync(join(root, '../../LICENSE'), join(root, 'LICENSE'));

rmSync(join(root, 'dist'), { recursive: true, force: true });
mkdirSync(join(root, 'dist'));
for (const name of ['extension', 'core'])
  await build({
    entryPoints: [join(root, `src/${name}.ts`)],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    external: ['vscode'],
    outfile: join(root, `dist/${name}.js`),
    sourcemap: true,
  });
// Written last: a running extension installed from this checkout loads the new build once it changes.
writeFileSync(join(root, '.build-id'), `${Date.now()}\n`);
