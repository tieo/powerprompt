import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const syntax = fileURLToPath(new URL('./.syntax/', import.meta.url));

export default defineConfig(({ mode }) => ({
  // Relative URLs only, so the build runs under any host name and base path.
  base: './',
  plugins: [react()],
  resolve: {
    // The parser's wasm build (scripts/syntax.mjs); Node reads the wasm from disk, browsers fetch it next to the module.
    alias: { '@powerprompt/syntax': syntax + (mode === 'test' ? 'node.js' : 'index.js') },
  },
  build: {
    target: 'es2022',
    rollupOptions: { input: { app: 'index.html', playground: 'playground.html' } },
  },
  test: {
    include: ['test/unit/**/*.test.ts'],
    environment: 'node',
  },
}));
