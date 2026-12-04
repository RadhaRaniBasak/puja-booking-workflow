import { defineConfig, devices } from '@playwright/test';

const PORT = process.env.E2E_PORT ?? '3200';
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  // Every test creates its own uniquely named bookings, so files can run side by side.
  fullyParallel: true,
  workers: process.env.CI ? 1 : 2,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /stages\.spec\.ts/ },
  ],
  webServer: {
    command: 'node e2e/server.mjs',
    url: baseURL,
    env: { E2E_PORT: PORT },
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
