// upload.html: send a backup to the server from the phone (phase 2, before in-app sync).
const { test, expect } = require('@playwright/test');
const path = require('path');

test('upload a backup to the server and read its status', async ({ page }) => {
  await page.goto('/upload.html');
  await page.locator('#token').fill('wrong');
  await page.locator('#st').click();
  await expect(page.locator('#out')).toHaveText('Token incorrecto.');
  await page.locator('#token').fill('e2e-token');            // set in playwright.config.js
  await page.locator('#file').setInputFiles(path.join(__dirname, 'fixtures', 'backup-schema1.json'));
  await page.locator('#up').click();
  await expect(page.locator('#out')).toContainText('registros guardados');
  await page.locator('#st').click();
  await expect(page.locator('#out')).toContainText(/Registros en el servidor: \d+/);
});
