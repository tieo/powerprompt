// Writes the talk after each edit of its edit script: data/<talk>/v<k>/<talk>.typ for
// k = 0 (as written) to the number of edits. The translate edit is the author's step,
// so a model translates the words and the result is checked to change nothing else.
//   node talk/versions.mjs <talk.typ> <edits.json>
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { basename, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { applyEdit } from './source.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [talkFile, editsFile] = process.argv.slice(2);
const name = basename(talkFile, '.typ');
const edits = JSON.parse(readFileSync(editsFile, 'utf8')).edits;
let src = readFileSync(talkFile, 'utf8');
const write = (k, s) => {
  const d = join(root, 'data', name, `v${k}`);
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, `${name}.typ`), s);
};
write(0, src);
for (const e of edits) {
  if (e.kind === 'translate') {
    const f = join(root, 'data', name, `v${e.n}`, `${name}.typ`);
    if (existsSync(f)) {
      src = readFileSync(f, 'utf8');
      continue;
    }
    const sys = `You translate a Typst source of a talk. Translate into ${e.to === 'de' ? 'German' : e.to} only the words that appear on screen and in #notes[...]: the text inside content brackets. Keep everything else byte for byte: every look: "..." string, every label <...>, every code block between \`\`\` fences, every function call, argument and bracket, comments and line structure. Reply with the full translated source and nothing else.`;
    const r = spawnSync('claude', ['-p', '--model', 'claude-sonnet-5-5', '--output-format', 'json', '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--no-session-persistence', '--system-prompt', sys, src], { encoding: 'utf8', maxBuffer: 1 << 26 });
    const j = JSON.parse(r.stdout);
    src = String(j.result).replace(/^```\w*\n/, '').replace(/\n```\s*$/, '\n');
    console.log(`translated with ${j.total_cost_usd?.toFixed(3)} USD`);
  } else src = applyEdit(src, e);
  write(e.n, src);
}
console.log(`${edits.length + 1} versions in data/${name}`);
