// Key flows of Recomp 4·D (phase 1 safety net before any refactor or sync work).
const { test, expect } = require('@playwright/test');
const { openApp, dbRecords, today } = require('./helpers');

test('app loads: phases, sessions and 6 exercises, no JS errors', async ({ page }) => {
  const errors = await openApp(page);
  await expect(page.locator('#phases .phase')).toHaveCount(3);
  await expect(page.locator('#tabs .tab')).toHaveCount(4);
  await expect(page.locator('#content .ex')).toHaveCount(6);
  await expect(page.locator('#cardioCard')).toBeVisible();
  // Switching session and phase re-renders without errors.
  await page.locator('#tabs .tab').nth(2).click();
  await page.locator('#phases .phase').nth(1).click();
  await expect(page.locator('#content .ex').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('log weight sets, saved to IndexedDB and shown after reload', async ({ page }) => {
  const errors = await openApp(page);
  const card = page.locator('#content .ex').first();
  await card.locator('.logbtn').click();
  const rows = card.locator('.setrow');
  await rows.nth(0).locator('.w').fill('60');
  await rows.nth(0).locator('.r').fill('8');
  await rows.nth(1).locator('.w').fill('60');
  await rows.nth(1).locator('.r').fill('7');
  await card.locator('.save').click();
  await expect(card.locator('.save')).toHaveText(/Saved/);

  const d = await today(page);
  const recs = (await dbRecords(page)).filter(r => r.type === 'weight');
  expect(recs).toHaveLength(1);
  expect(recs[0]).toMatchObject({ date: d, unit: 'kg', sets: [{ w: 60, r: 8 }, { w: 60, r: 7 }] });
  expect(recs[0].id).toBe(`${recs[0].key}:${d}`);

  await page.reload();
  await expect(page.locator('#content .ex').first().locator('.ex-last')).toContainText('60kg×8');
  expect(errors).toEqual([]);
});

test('second save the same day replaces the first (correction)', async ({ page }) => {
  await openApp(page);
  const card = page.locator('#content .ex').first();
  await card.locator('.logbtn').click();
  await card.locator('.setrow .r').first().fill('5');
  await card.locator('.setrow .w').first().fill('50');
  await card.locator('.save').click();
  await expect(card.locator('.save')).toHaveText(/Saved/);
  await card.locator('.setrow .w').first().fill('55');
  await card.locator('.save').click();
  await expect(card.locator('.save')).toHaveText(/Saved/);
  const recs = (await dbRecords(page)).filter(r => r.type === 'weight');
  expect(recs).toHaveLength(1);
  expect(recs[0].sets[0].w).toBe(55);
});

test('empty save stores nothing', async ({ page }) => {
  await openApp(page);
  const card = page.locator('#content .ex').first();
  await card.locator('.logbtn').click();
  await card.locator('.save').click();
  await expect(card.locator('.save')).toHaveText('Nothing to save');
  expect((await dbRecords(page)).filter(r => r.type)).toHaveLength(0);
});

test('log cardio on the session card', async ({ page }) => {
  await openApp(page);
  await page.locator('#cardioLogBtn').click();
  await page.locator('#cardio-log .cmin').fill('25');
  await page.locator('#cardio-log .cmod').fill('bike');
  await page.locator('#cardioSave').click();
  await expect(page.locator('#cardioSave')).toHaveText(/Saved/);
  const recs = (await dbRecords(page)).filter(r => r.kind === 'cardio');
  expect(recs).toHaveLength(1);
  expect(recs[0].fields).toEqual({ min: 25, modality: 'bike' });
  await page.reload();
  await expect(page.locator('#cardio-last')).toContainText('25 min');
});

test('log body metrics from the dashboard', async ({ page }) => {
  await openApp(page);
  await page.locator('#dashBtn').click();
  await page.locator('#dash .d-tab[data-d="body"]').click();
  await page.locator('#bodyLogBtn').click();
  await page.locator('#body-log .bm[data-k="bw"]').fill('82.5');
  await page.locator('#body-log .bm[data-k="waist"]').fill('90');
  await page.locator('#bodySave').click();
  await expect(page.locator('#bodySave')).toHaveText(/Saved/);
  const recs = (await dbRecords(page)).filter(r => r.key === 'body');
  expect(recs).toHaveLength(1);
  expect(recs[0]).toMatchObject({ bwUnit: 'kg', m: { bw: 82.5, waist: 90 } });
});

test('adherence counts today after logging an exercise', async ({ page }) => {
  await openApp(page);
  const card = page.locator('#content .ex').first();
  await card.locator('.logbtn').click();
  await card.locator('.setrow .w').first().fill('40');
  await card.locator('.setrow .r').first().fill('10');
  await card.locator('.save').click();
  await expect(card.locator('.save')).toHaveText(/Saved/);
  await page.locator('#habitBtn').click();
  await expect(page.locator('#stWeek')).toHaveText('1');
  await expect(page.locator('#stStreak')).toHaveText('1');
});

test('timer opens, rest timer starts and closes without errors', async ({ page }) => {
  const errors = await openApp(page);
  await page.locator('#fab').click();
  await expect(page.locator('#timer')).toBeVisible();
  await page.locator('#tStart').click();
  await expect(page.locator('#tTime')).not.toHaveText('00:00');
  await page.locator('#tReset').click();
  await page.locator('#tClose').click();
  expect(errors).toEqual([]);
});

test('circuit: Finalizar logs the minutes as cardio', async ({ page }) => {
  await openApp(page);
  await page.locator('#fab').click();
  await page.locator('[data-mode="circuit"]').click();
  await page.locator('#circuitSel').selectOption('lib:Full-body HIIT');
  await page.locator('#tStart').click();
  await expect(page.locator('#tFinish')).toBeVisible();
  await page.locator('#tFinish').click();
  await expect(page.locator('#tTag')).toHaveText('Saved!');
  const recs = (await dbRecords(page)).filter(r => String(r.key).startsWith('cardio:circuit:'));
  expect(recs).toHaveLength(1);
  expect(recs[0].fields).toEqual({ min: 1, modality: 'Full-body HIIT' });
});

test('add an extra exercise for today and remove it', async ({ page }) => {
  await openApp(page);
  await page.locator('#addExBtn').click();
  await page.locator('#addPanel .swopt').first().click();
  await expect(page.locator('#content .ex')).toHaveCount(7);
  await expect(page.locator('#content .ex-add')).toHaveCount(1);
  await page.locator('#content .ex-add .rmbtn').click();
  await expect(page.locator('#content .ex')).toHaveCount(6);
});

test('classic version is still available with the same data', async ({ page }) => {
  await openApp(page);
  const card = page.locator('#content .ex').first();
  await card.locator('.logbtn').click();
  await card.locator('.setrow .w').first().fill('42');
  await card.locator('.setrow .r').first().fill('9');
  await card.locator('.save').click();
  await expect(card.locator('.save')).toHaveText(/Saved/);
  await page.goto('/classic.html');
  await expect(page.locator('#content .ex').first().locator('.ex-last')).toContainText('42kg×9');
});
