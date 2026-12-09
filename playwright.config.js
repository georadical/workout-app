// @ts-check
const { defineConfig, devices } = require('@playwright/test');

// iPhone (WebKit) is the real target. Locally only Chromium may be installed,
// so `npm test -- --project=chromium` runs without WebKit; CI runs both.
module.exports = defineConfig({
  testDir: './tests',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://localhost:4173', trace: 'off' },
  webServer: { command: 'node tests/serve.js', url: 'http://localhost:4173/workout.html', reuseExistingServer: !process.env.CI },
  projects: [
    { name: 'iphone-webkit', use: { ...devices['iPhone 15'] } },
    { name: 'chromium', use: { ...devices['Pixel 7'] } },
  ],
});
