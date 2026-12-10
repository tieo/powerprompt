// Browser tests of the inputs in spec/ui.yaml, against the built client served under a base path. Playwright and
// its browsers come from the Nix store (NODE_PATH, PLAYWRIGHT_BROWSERS_PATH), see packages/web/README.md.
import { defineConfig } from '@playwright/test';

// test/browser.mjs picks a free port per run, so runs of several sessions on one host never meet; workers read the
// same port from the environment the runner set.
const PORT = Number(process.env.PP_E2E_PORT) || 4791;

export default defineConfig({
  testDir: '.',
  timeout: 60_000,
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}/some/base/`,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: 'dark',
  },
  webServer: {
    command: `node ../serve.mjs ${PORT} /some/base/`,
    url: `http://127.0.0.1:${PORT}/some/base/index.html`,
    reuseExistingServer: false,
  },
});
