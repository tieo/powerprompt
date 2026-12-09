// The Chromium to drive: CHROME if set, else the one on PATH, else the Nix package
// (built or fetched once, then served from the store).
import { execFileSync } from 'node:child_process';

export function chromePath() {
  if (process.env.CHROME) return process.env.CHROME;
  try {
    return execFileSync('sh', ['-c', 'command -v chromium'], { encoding: 'utf8' }).trim();
  } catch {
    const out = execFileSync('nix', ['build', '--no-link', '--print-out-paths', 'nixpkgs#chromium'], { encoding: 'utf8' }).trim();
    return out.split('\n')[0] + '/bin/chromium';
  }
}
