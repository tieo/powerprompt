// Exports every measured run as a judge subject: work/subjects/<variant>/<model>/<scene>-r<k>/
// with its state screenshots and the scene's looks.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = JSON.parse(readFileSync(join(root, 'data/source.json'), 'utf8'));
const rd = join(root, 'results');
const dirs = [];
for (const v of existsSync(rd) ? readdirSync(rd).filter((d) => !d.endsWith('.json') && d !== 'fixture') : [])
  for (const m of readdirSync(join(rd, v)))
    for (const f of readdirSync(join(rd, v, m))) {
      const r = JSON.parse(readFileSync(join(rd, v, m, f), 'utf8'));
      if (!r.res) continue;
      const sc = src.structure.scenes.find((s) => s.id === r.run.scene);
      const dir = join(root, 'work/subjects', v, m, f.replace('.json', ''));
      mkdirSync(dir, { recursive: true });
      const shots = r.res.steps.map((s, k) => {
        writeFileSync(join(dir, `step-${k}.jpg`), Buffer.from((s.full || s.jpeg).split(',')[1], 'base64'));
        return `step-${k}.jpg`;
      });
      const looks = [sc.look, ...sc.states.map((s) => s.look), ...sc.elements.map((e) => e.look)].filter(Boolean);
      writeFileSync(join(dir, 'subject.json'), JSON.stringify({ id: `${v}/${m}/${f.replace('.json', '')}`, kind: 'run', looks, shots }));
      dirs.push(dir);
    }
console.log(dirs.join('\n'));
