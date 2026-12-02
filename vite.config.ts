import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1800 },
  server: { port: 5199 },
  test: { include: ['tests/unit/**/*.test.ts'], testTimeout: 60000 },
});
