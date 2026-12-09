import { defineConfig } from '@playwright/test';
import { execFileSync } from 'node:child_process';

// The Chromium from the repository flake's dev shell (PP_CHROMIUM), else one on PATH.
function chromium(): string | undefined {
  if (process.env.PP_CHROMIUM) return process.env.PP_CHROMIUM;
  try {
    return execFileSync('sh', ['-c', 'command -v chromium'], { encoding: 'utf8' }).trim() || undefined;
  } catch {
    return undefined;
  }
}

export default defineConfig({
  testDir: 'test/e2e',
  timeout: 120_000,
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  use: {
    browserName: 'chromium',
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    launchOptions: { executablePath: chromium() },
  },
});
