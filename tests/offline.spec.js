// PWA: once loaded, the app must open with no connection (service worker cache).
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

test('app reloads offline after first visit', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright WebKit on Linux lacks reliable service worker support; verify on the iPhone.');
  await openApp(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();                       // now controlled by the SW
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#pickSession')).toBeVisible();
  await page.locator('#tabs .tab').first().click();
  await expect(page.locator('#content .ex')).toHaveCount(6);
});
