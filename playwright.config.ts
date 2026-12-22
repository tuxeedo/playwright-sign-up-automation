import { defineConfig, devices } from '@playwright/test';

// Change the address here, or set the BASE_URL environment variable.
const BASE_URL = process.env.BASE_URL || 'https://authorized-partner.vercel.app';

export default defineConfig({
  testDir: './tests',
  timeout: 300_000,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }], ['./reporter.ts']],
  use: {
    baseURL: BASE_URL,
    screenshot: 'only-on-failure',
    video: 'on',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
