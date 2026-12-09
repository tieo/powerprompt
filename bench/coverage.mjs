// Coverage of the benchmark scenes. Reads the dimensions from the matrix in README.md and the `// tags:` and
// `// tier:` lines of every .typ file under scenes/ and talks/ (or of the files given as arguments). The smoke
// tier must carry every value of every dimension at least once; the full tier (every smoke and full file) must
// carry every pair of values from two different dimensions. Complex talks are listed on their own with the
// values each carries, and count towards neither. Prints each value or pair a tier misses and exits 1 on any
// miss, on an unknown dimension, value or tier, or on a scene missing a dimension.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const showCounts = args.includes('--counts');
const paths = args.filter((a) => !a.startsWith('--'));

function readMatrix() {
  const readme = readFileSync(join(here, 'README.md'), 'utf8');
  const block = readme.split('<!-- matrix:start -->')[1]?.split('<!-- matrix:end -->')[0];
  if (!block) throw new Error('README.md has no matrix between the markers');
  const dims = new Map();
  for (const line of block.split('\n')) {
    const cells = line.split('|').map((c) => c.trim()).filter(Boolean);
    if (cells.length !== 2 || cells[0] === 'dimension' || /^-+$/.test(cells[0])) continue;
    dims.set(cells[0], cells[1].split(',').map((v) => v.trim()));
  }
  return dims;
}

function sceneFiles() {
  if (paths.length) return paths;
  return ['scenes', 'talks'].flatMap((sub) => {
    const dir = join(here, sub);
    return readdirSync(dir).filter((f) => f.endsWith('.typ')).sort().map((f) => join(dir, f));
  });
}

const dims = readMatrix();
const names = [...dims.keys()];
const problems = [];
const scenes = [];

for (const file of sceneFiles()) {
  const label = relative(process.cwd(), file);
  const text = readFileSync(file, 'utf8').split('\n');
  const lines = text.filter((l) => l.startsWith('// tags:'));
  const tier = text.find((l) => l.startsWith('// tier:'))?.slice('// tier:'.length).trim();
  if (!lines.length) problems.push(`${label}: no // tags: line`);
  if (!['smoke', 'full', 'complex'].includes(tier)) problems.push(`${label}: tier must be smoke, full or complex, is ${tier}`);
  lines.forEach((line, i) => {
    const scene = { label: `${label}#${i + 1}`, tier, values: new Map() };
    for (const field of line.slice('// tags:'.length).trim().split(/\s+/)) {
      const [dim, list] = field.split('=');
      if (!dims.has(dim)) { problems.push(`${scene.label}: unknown dimension ${dim}`); continue; }
      const vals = list.split(',');
      for (const v of vals) if (!dims.get(dim).includes(v)) problems.push(`${scene.label}: unknown ${dim} value ${v}`);
      scene.values.set(dim, vals);
    }
    for (const d of names) if (!scene.values.has(d)) problems.push(`${scene.label}: missing ${d}`);
    if (tier !== 'complex' && scene.values.get('anim')?.includes('none') && scene.values.get('anim').length > 1)
      problems.push(`${scene.label}: anim=none together with another animation`);
    scenes.push(scene);
  });
}

const complex = scenes.filter((s) => s.tier === 'complex');
const full = scenes.filter((s) => s.tier !== 'complex');
const covered = new Set();
for (const s of full) {
  for (let a = 0; a < names.length; a++) {
    for (let b = a + 1; b < names.length; b++) {
      for (const va of s.values.get(names[a]) ?? []) {
        for (const vb of s.values.get(names[b]) ?? []) covered.add(`${names[a]}=${va} ${names[b]}=${vb}`);
      }
    }
  }
}

const smoke = scenes.filter((s) => s.tier === 'smoke');
const smokeMissing = [];
let valueTotal = 0;
for (const d of names) {
  for (const v of dims.get(d)) {
    valueTotal++;
    if (!smoke.some((s) => s.values.get(d)?.includes(v))) smokeMissing.push(`${d}=${v}`);
  }
}

const missing = [];
let total = 0;
for (let a = 0; a < names.length; a++) {
  for (let b = a + 1; b < names.length; b++) {
    for (const va of dims.get(names[a])) {
      for (const vb of dims.get(names[b])) {
        total++;
        const key = `${names[a]}=${va} ${names[b]}=${vb}`;
        if (!covered.has(key)) missing.push(key);
      }
    }
  }
}

if (showCounts) {
  for (const d of names) {
    const counts = dims.get(d).map((v) => `${v} ${full.filter((s) => s.values.get(d)?.includes(v)).length}`);
    console.log(`${d}: ${counts.join(', ')}`);
  }
}
for (const p of problems) console.log(`problem: ${p}`);
for (const m of smokeMissing) console.log(`smoke misses value: ${m}`);
for (const m of missing) console.log(`full misses pair: ${m}`);
console.log(`smoke: ${smoke.length} scenes, ${valueTotal - smokeMissing.length}/${valueTotal} values covered`);
console.log(`full: ${full.length} scenes, ${total - missing.length}/${total} pairs covered`);
for (const s of complex) {
  const n = names.reduce((sum, d) => sum + (s.values.get(d)?.length ?? 0), 0);
  console.log(`complex: ${s.label.replace(/#1$/, '')}, ${n}/${valueTotal} values`);
}
process.exit(missing.length || smokeMissing.length || problems.length ? 1 : 0);
