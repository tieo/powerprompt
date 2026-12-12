import wasm from 'vite-plugin-wasm';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { frameHtml } from '@powerprompt/player';

/** The player's frame as a file of its own (player-frame.html beside the pages): loaded from a URL, the sandboxed
 *  frame gets a process of its own, so the scenes it runs never hold up the editor. */
function playerFrame(): Plugin {
  return {
    name: 'player-frame',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.split('?')[0].endsWith('/player-frame.html')) return next();
        res.setHeader('content-type', 'text/html');
        res.end(frameHtml());
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'player-frame.html', source: frameHtml() });
    },
  };
}

/** The commit the client is built from, for every error report: PP_BUILD where the build sets it (the Nix build has no
 *  .git), else git's own, marked dirty when the tree has changes. */
function buildId(): string {
  if (process.env.PP_BUILD) return process.env.PP_BUILD;
  const git = (...a: string[]) => execFileSync('git', a, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  try {
    const sha = git('rev-parse', 'HEAD');
    return git('status', '--porcelain', '--', '.', '../player').length ? `${sha}-dirty` : sha;
  } catch {
    return 'dev';
  }
}

const syntax = fileURLToPath(new URL('./.syntax/', import.meta.url));

export default defineConfig(({ mode }) => ({
  // Relative URLs only, so the build runs under any host name and base path.
  base: './',
  plugins: [
    wasm(),
    react(),
    playerFrame(),
    mode === 'vscode' && {
      name: 'vscode-native-editor',
      generateBundle(_, bundle) {
        for (const chunk of Object.values(bundle)) {
          if (chunk.type === 'chunk' && chunk.moduleIds.some((id) => id.includes('/@codemirror/view/')))
            this.error('VS Code owns the text editor. Its webview must not bundle the CodeMirror view.');
        }
      },
    },
  ],
  define: { __BUILD__: JSON.stringify(buildId()) },
  resolve: {
    // The parser's wasm build (scripts/syntax.mjs); Node reads the wasm from disk, browsers fetch it next to the module.
    alias: { '@powerprompt/syntax': syntax + (mode === 'test' ? 'node.js' : 'index.js') },
  },
  // `--mode vscode` builds the VS Code webview's page alone into dist-vscode, which packages/vscode ships.
  build: {
    target: 'es2022',
    outDir: mode === 'vscode' ? 'dist-vscode' : 'dist',
    rollupOptions: { input: (mode === 'vscode' ? { vscode: 'vscode.html' } : { app: 'index.html', playground: 'playground.html' }) as Record<string, string> },
  },
  test: {
    include: ['test/unit/**/*.test.ts'],
    environment: 'node',
  },
}));
