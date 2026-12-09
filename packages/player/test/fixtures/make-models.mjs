// Parses the sources the tests play into models with the built @powerprompt/syntax package:
// node make-models.mjs <package dir>   (the output of `nix build .#pp-syntax-wasm`)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '../../../..');
const { parse } = await import(pathToFileURL(join(process.argv[2], 'node.js')).href);
const dirs = [join(here, 'sources'), join(repo, 'bench/talks'), join(repo, 'bench/scenes'), join(repo, 'examples')];
for (const d of dirs)
  for (const f of readdirSync(d).filter((f) => f.endsWith('.typ'))) {
    const doc = parse(readFileSync(join(d, f), 'utf8'));
    const errors = doc.diagnostics.filter((x) => x.severity === 'error');
    if (errors.length) console.error(`${f}: ${errors.length} errors, first: ${errors[0].message}`);
    const name = `${basename(d)}-${f.replace(/\.typ$/, '')}.json`;
    writeFileSync(join(here, 'models', name), JSON.stringify(doc) + '\n');
  }
