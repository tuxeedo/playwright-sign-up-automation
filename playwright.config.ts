import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 240_000,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['json', { outputFile: 'submission/results.json' }],
  ],
  use: {
    baseURL: 'https://authorized-partner.vercel.app',
    video: 'on',
    screenshot: 'on',
    trace: 'on',
    viewport: { width: 1280, height: 800 },
    actionTimeout: 15_000,
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
