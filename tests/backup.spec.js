// Export / import must keep working until server sync replaces it (phase 4).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { openApp, dbRecords } = require('./helpers');

test('export then import into a fresh install restores logs and settings', async ({ browser }, testInfo) => {
  // 1) Phone with data
  const ctxA = await browser.newContext();
  const a = await ctxA.newPage();
  await a.addInitScript(() => { Object.defineProperty(navigator, 'canShare', { value: undefined }); });
  await openApp(a);
  const card = a.locator('#content .ex').nth(1); // bench
  await card.locator('.logbtn').click();
  await card.locator('.setrow .w').first().fill('70');
  await card.locator('.setrow .r').first().fill('6');
  await card.locator('.ut[data-u="lb"]').click();            // per-exercise unit setting (__units__)
  await expect(card.locator('.ut[data-u="lb"]')).toHaveClass(/on/); // panel re-rendered
  await card.locator('.setrow .w').first().fill('150');
  await card.locator('.setrow .r').first().fill('6');
  await card.locator('.save').click();
  await expect(card.locator('.save')).toHaveText(/Saved/);
  const before = await dbRecords(a);

  await a.locator('#gearBtn').click();
  const [dl] = await Promise.all([a.waitForEvent('download'), a.locator('#exportBtn').click()]);
  const file = testInfo.outputPath('backup.json');
  await dl.saveAs(file);
  const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
  expect(backup).toMatchObject({ app: 'recomp4d', schema: 1 });
  expect(backup.logs.some(r => r.id === '__units__')).toBe(true);
  await ctxA.close();

  // 2) Fresh install
  const ctxB = await browser.newContext();
  const b = await ctxB.newPage();
  b.on('dialog', d => d.accept());
  await openApp(b);
  expect((await dbRecords(b)).filter(r => r.type)).toHaveLength(0);
  await b.locator('#gearBtn').click();
  await b.locator('#importFile').setInputFiles(file);
  await expect(b.locator('#content .ex').nth(1).locator('.ex-last')).toContainText('150lb×6');
  const after = await dbRecords(b);
  const strip = rs => rs.map(r => r.id).sort();
  expect(strip(after)).toEqual(expect.arrayContaining(strip(before)));
  await ctxB.close();
});

test('import accepts a legacy schema:1 backup', async ({ page }) => {
  page.on('dialog', d => d.accept());
  await openApp(page);
  await page.locator('#gearBtn').click();
  await page.locator('#importFile').setInputFiles(path.join(__dirname, 'fixtures', 'backup-schema1.json'));
  await expect.poll(async () => (await dbRecords(page)).length).toBeGreaterThanOrEqual(3);
  const recs = await dbRecords(page);
  expect(recs.find(r => r.key === 'body').m.bw).toBe(84);
  expect(recs.find(r => r.kind === 'cardio').fields.min).toBe(30);
});
