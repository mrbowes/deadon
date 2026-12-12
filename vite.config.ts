import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// Served from https://mrbowes.github.io/deadon/ on GitHub Pages (dev server uses the same path).
export default defineConfig({
  base: '/deadon/',
  build: { target: 'es2020' },
  define: { __APP_VERSION__: JSON.stringify(version) },
});
