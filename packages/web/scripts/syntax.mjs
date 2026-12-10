// Builds the parser's npm package (Rust compiled to wasm) with the repository flake and links the result at
// packages/web/.syntax, where Vite and Vitest resolve @powerprompt/syntax; the workspace package holds only its
// sources, since the wasm is a build output.
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
execFileSync('nix', ['build', `${join(web, '../..')}#pp-syntax-wasm`, '--out-link', join(web, '.syntax')], {
  stdio: 'inherit',
});
