import { defineConfig, devices } from '@playwright/test';

// Production check (CI prod-check job): no local server, real site.
export default defineConfig({
  testDir: 'test/prod',
  timeout: 60_000,
  retries: 2,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'https://wordcard.link' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
});
