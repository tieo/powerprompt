// Exports every measured run as a judge subject: work/subjects/<variant>/<model>/<scene>-r<k>/
// with its state screenshots and the scene's looks.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
import { scene as sceneOf, looksOf, resultsDir as rd, subjectsDir } from '../data.mjs';
const dirs = [];
for (const v of existsSync(rd) ? readdirSync(rd).filter((d) => !d.endsWith('.json') && d !== 'fixture') : [])
  for (const m of readdirSync(join(rd, v)))
    for (const f of readdirSync(join(rd, v, m))) {
      const r = JSON.parse(readFileSync(join(rd, v, m, f), 'utf8'));
      if (!r.res) continue;
      const sc = sceneOf(r.run.scene);
      const dir = join(subjectsDir, v, m, f.replace('.json', ''));
      mkdirSync(dir, { recursive: true });
      const shots = r.res.steps.map((s, k) => {
        writeFileSync(join(dir, `step-${k}.jpg`), Buffer.from((s.full || s.jpeg).split(',')[1], 'base64'));
        return `step-${k}.jpg`;
      });
      const looks = looksOf(sc);
      writeFileSync(join(dir, 'subject.json'), JSON.stringify({ id: `${v}/${m}/${f.replace('.json', '')}`, kind: 'run', looks, shots }));
      dirs.push(dir);
    }
if (!dirs.length) {
  console.error(`subjects: no measured run with screenshots under ${rd}`);
  process.exit(1);
}
console.log(dirs.join('\n'));
