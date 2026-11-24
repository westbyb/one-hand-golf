import { defineConfig } from 'vitest/config';
import { serviceWorker } from './tools/sw-plugin.mjs';

export default defineConfig({
  base: './',
  build: { target: 'es2022' },
  plugins: [serviceWorker()],
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
