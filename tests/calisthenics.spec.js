// Calisthenics first: dips / pull-ups lead the sessions and every set records
// how it was done (bodyweight, band, machine assist or added load).
const { test, expect } = require('@playwright/test');
const { openApp, dbRecords, today } = require('./helpers');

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
  const rows = card.locator('.setrow');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0).locator('.w')).toHaveCount(0); // bodyweight: no load field
  await rows.nth(0).locator('.r').fill('10');
  await rows.nth(1).locator('.mode').click(); // BW -> Band
  await rows.nth(1).locator('.r').fill('8');
  await rows.nth(2).locator('.mode').click();
  await rows.nth(2).locator('.mode').click(); // -> Machine
  await rows.nth(2).locator('.w').fill('20');
  await rows.nth(2).locator('.r').fill('6');
  await rows.nth(3).locator('.mode').click();
  await rows.nth(3).locator('.mode').click();
  await rows.nth(3).locator('.mode').click(); // -> Weighted
  await rows.nth(3).locator('.w').fill('5');
  await rows.nth(3).locator('.r').fill('5');
  await card.locator('.save').click();
  await expect(card.locator('.save')).toHaveText(/Saved/);

  const d = await today(page);
  const recs = (await dbRecords(page)).filter(r => r.type === 'bw');
  expect(recs).toHaveLength(1);
  expect(recs[0]).toMatchObject({ date: d, unit: 'kg', sets: [{ m: 'bw', r: 10 }, { m: 'band', r: 8 }, { m: 'machine', w: 20, r: 6 }, { m: 'add', w: 5, r: 5 }] });
  expect(recs[0].updatedAt).toBe(recs[0].ts);
  await expect(card.locator('.ex-last')).toContainText('10 · band×8 · −20kg×6 · +5kg×5');

  // "All sets" toggle sets every row
  await card.locator('.mode-tog [data-m="add"]').click();
  await expect(card.locator('.setrow .mode[data-m="add"]')).toHaveCount(4);

  // Progress: e1RM from bodyweight ± load; best = 80×(1+10/30) = 106.7 (vs (80+5)×(1+5/30) = 99.2)
  await page.locator('.nav-tab[data-tab="progress"]').click();
  await page.locator('#exSelect').selectOption('dip');
  await expect(page.locator('#liftStats')).toContainText('106.7kg');
  await expect(page.locator('#paneLift')).toContainText('One point so far: 29 reps');
  expect(errors).toEqual([]);
});

test('next session starts from last session modes', async ({ page }) => {
  await openApp(page);
  await page.locator('#tabs .tab').nth(1).click();
  const card = page.locator('#content .ex').first(); // pull-ups
  await card.locator('.logbtn').click();
  await card.locator('.mode-tog [data-m="band"]').click();
  await card.locator('.setrow .r').first().fill('6');
  await card.locator('.save').click();
  await expect(card.locator('.save')).toHaveText(/Saved/);
  await page.reload();
  await page.locator('#tabs .tab').nth(1).click();
  const c2 = page.locator('#content .ex').first();
  await c2.locator('.logbtn').click();
  await expect(c2.locator('.setrow .mode[data-m="band"]')).toHaveCount(4);
});
