import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e', timeout: 60000, reporter: 'line',
  use: { baseURL: 'http://localhost:5197', viewport: { width: 1280, height: 720 } },
  webServer: { command: 'npm run dev -- --port 5197 --strictPort', url: 'http://localhost:5197', reuseExistingServer: false },
});
