// Judge calibration: every judge scores the reference scenes and the first chat's
// output (work/calib, from calib-assets.mjs). A judge is trusted only when it scores
// every reference clearly above every old scene. Writes work/calib/calibration.json.
//   node judge/calibrate.mjs [--judges sonnet,haiku,opus,gpt-6.2-sol]
import { readdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { judge } from './judge.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'work/calib');
const args = process.argv.slice(2);
const ji = args.indexOf('--judges');
const judges = ji >= 0 ? args[ji + 1].split(',') : ['sonnet', 'haiku', 'opus'];
// Thresholds of "clearly": references at 7 or above on average, old at 4.5 or below,
// and the lowest reference at least 2 points above the highest old scene.
const RULE = { refMean: 7, oldMean: 4.5, gap: 2 };

const subjects = readdirSync(dir).filter((d) => existsSync(join(dir, d, 'subject.json')));
const kind = (d) => JSON.parse(readFileSync(join(dir, d, 'subject.json'), 'utf8')).kind;
const res = {};
await Promise.all(
  judges.map(async (j) => {
    res[j] = {};
    for (const d of subjects) res[j][d] = await judge(j, join(dir, d));
  }),
);
const mean = (xs) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null);
const out = { rule: RULE, judges: {} };
for (const j of judges) {
  const ref = subjects.filter((d) => kind(d) === 'reference').map((d) => res[j][d].verdict?.overall).filter(Number.isFinite);
  const old = subjects.filter((d) => kind(d) === 'old').map((d) => res[j][d].verdict?.overall).filter(Number.isFinite);
  const errors = subjects.filter((d) => !res[j][d].verdict).map((d) => `${d}: ${res[j][d].error || 'unparsed'}`);
  const ok = !errors.length && mean(ref) >= RULE.refMean && mean(old) <= RULE.oldMean && Math.min(...ref) - Math.max(...old) >= RULE.gap;
  out.judges[j] = { trusted: ok, refMean: mean(ref), oldMean: mean(old), gap: ref.length && old.length ? Math.min(...ref) - Math.max(...old) : null, scores: Object.fromEntries(subjects.map((d) => [d, res[j][d].verdict || null])), errors };
  console.log(j.padEnd(14), ok ? 'TRUSTED' : 'rejected', `refs ${mean(ref)?.toFixed(1)}`, `old ${mean(old)?.toFixed(1)}`, `gap ${out.judges[j].gap?.toFixed(1)}`, errors.length ? `${errors.length} errors` : '');
}
writeFileSync(join(dir, 'calibration.json'), JSON.stringify(out, null, 1));
