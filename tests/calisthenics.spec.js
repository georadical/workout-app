// Calisthenics first: dips / pull-ups lead the sessions and every set records
// how it was done (bodyweight, band, machine assist or added load).
const { test, expect } = require('@playwright/test');
const { openApp, dbRecords, today, addSet } = require('./helpers');

test('calisthenics lead sessions A, B and D', async ({ page }) => {
  const errors = await openApp(page);
  const names = page.locator('#content .ex-name');
  await expect(names.first()).toContainText('Parallel-bar dips');
  await expect(page.locator('#content .ex').first().locator('.ex-rx')).toContainText('4 × 7–10');
  await page.locator('#tabs .tab').nth(1).click();
  await expect(names.first()).toContainText('Pull-ups');
  await expect(page.locator('#content .ex').first().locator('.ex-rx')).toContainText('4 × 4–6');
  await expect(names).toContainText(['Inverted row']);
  await page.locator('#tabs .tab').nth(3).click();
  await expect(names.nth(0)).toContainText('Wall handstand hold');
  await expect(names.nth(2)).toContainText('Pull-ups');
  expect(errors).toEqual([]);
});

test('bodyweight sets: mode per set, saved with load and shown in progress', async ({ page }) => {
  const errors = await openApp(page);
  // bodyweight 80 kg
  await page.locator('.nav-tab[data-tab="progress"]').click();
  await page.locator('#dash .d-tab[data-d="body"]').click();
  await page.locator('#bodyLogBtn').click();
  await page.locator('#body-log .bm[data-k="bw"]').fill('80');
  await page.locator('#bodySave').click();
  await expect(page.locator('#bodySave')).toHaveText(/Saved/);
  await page.locator('.nav-tab[data-tab="strength"]').click();

  const card = page.locator('#content .ex').first(); // dips
  await card.locator('.logbtn').click();
  await expect(card.locator('.set-form .w')).toHaveCount(0); // bodyweight: no load field
  await card.locator('.set-form .cancel').click();
  await addSet(card, { r: 10 });
  await addSet(card, { mode: 'band', r: 8 });
  await addSet(card, { mode: 'machine', w: 20, r: 6 });
  await addSet(card, { mode: 'add', w: 5, r: 5 });
  await card.locator('.ex-compact').click(); // 4/4 sets: the card is compact until expanded
  await expect(card.locator('.logged-set')).toHaveText([/BW×10/, /band×8/, /−20kg×6/, /\+5kg×5/]);

  const d = await today(page);
  const recs = (await dbRecords(page)).filter(r => r.type === 'bw');
  expect(recs).toHaveLength(1);
  expect(recs[0]).toMatchObject({ date: d, unit: 'kg', sets: [{ m: 'bw', r: 10 }, { m: 'band', r: 8 }, { m: 'machine', w: 20, r: 6 }, { m: 'add', w: 5, r: 5 }] });
  expect(recs[0].updatedAt).toBe(recs[0].ts);

  // Progress: e1RM from bodyweight ± load; best = 80×(1+10/30) = 106.7 (vs (80+5)×(1+5/30) = 99.2)
  await page.locator('.nav-tab[data-tab="progress"]').click();
  await page.locator('#exSelect').selectOption('dip');
  await expect(page.locator('#liftStats')).toContainText('106.7kg');
  await expect(page.locator('#paneLift')).toContainText('One point so far: 29 reps');
  expect(errors).toEqual([]);
});

test('next set starts from the previous set of the same day', async ({ page }) => {
  await openApp(page);
  await page.locator('#tabs .tab').nth(1).click();
  const card = page.locator('#content .ex').first(); // pull-ups
  await addSet(card, { mode: 'machine', w: 15, r: 6 });
  await card.locator('.logbtn').click();
  await expect(card.locator('.set-form .mode-tog [data-m="machine"]')).toHaveClass(/on/);
  await expect(card.locator('.set-form .w')).toHaveValue('15');
  await expect(card.locator('.set-form .r')).toHaveValue('');
});
