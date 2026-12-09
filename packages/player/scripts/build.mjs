// Builds the frame runtime into one script, embeds it into the host module, and writes the type declarations.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
rmSync(join(root, 'dist'), { recursive: true, force: true });
const frame = await build({
  entryPoints: [join(root, 'src/frame/main.ts')],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  minify: true,
  write: false,
  loader: { '.svg': 'text' },
});
await build({
  entryPoints: [join(root, 'src/index.ts')],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  outfile: join(root, 'dist/index.js'),
  define: { __PP_FRAME__: JSON.stringify(frame.outputFiles[0].text) },
});
execFileSync(join(root, 'node_modules/.bin/tsc'), ['--emitDeclarationOnly', '-p', root], { stdio: 'inherit' });
