import { defineConfig } from 'vite';

// Served from https://mrbowes.github.io/deadon/ on GitHub Pages (dev server uses the same path).
export default defineConfig({
  base: '/deadon/',
  build: { target: 'es2020' },
});
