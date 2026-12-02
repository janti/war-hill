import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e', timeout: 60000, reporter: 'line',
  use: { baseURL: 'http://localhost:5199', viewport: { width: 1280, height: 720 } },
  webServer: { command: 'npm run dev -- --strictPort', url: 'http://localhost:5199', reuseExistingServer: false },
});
