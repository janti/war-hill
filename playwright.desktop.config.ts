import { defineConfig } from '@playwright/test';

export default defineConfig({ testDir: 'tests/desktop', timeout: 90000, reporter: 'line' });
