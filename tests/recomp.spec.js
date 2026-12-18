// Recomposition tracking: weekly weight vs waist, daily protein, double progression.
const { test, expect } = require('@playwright/test');
const { openApp, dbRecords, today, addSet } = require('./helpers');

/** Write records straight into IndexedDB (seeding history). */
function putRecords(page, recs) {
  return page.evaluate((recs) => new Promise((res, rej) => {
    const r = indexedDB.open('recompLog');
    r.onerror = () => rej(r.error);
    r.onsuccess = () => {
      const tx = r.result.transaction('logs', 'readwrite');
      recs.forEach((x) => tx.objectStore('logs').put(x));
      tx.oncomplete = () => { r.result.close(); res(); };
    };
  }), recs);
}
/** Date `n` days before `d` (YYYY-MM-DD). */
const minusDays = (d, n) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() - n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };

test('body: weight and waist saved at different times merge into one daily record', async ({ page }) => {
  const errors = await openApp(page);
  await page.locator('.nav-tab[data-tab="progress"]').click();
  await page.locator('#dash .d-tab[data-d="body"]').click();
  await expect(page.locator('#waistDue')).toBeVisible();
  await page.locator('#bodyLogBtn').click();
  await page.locator('#body-log .bm[data-k="bw"]').fill('82');
  await page.locator('#bodySave').click();
  await expect(page.locator('#bodySave')).toHaveText(/Saved/);
  await page.locator('#body-log .bm[data-k="waist"]').fill('90');
  await page.locator('#bodySave').click();
  await expect(page.locator('#bodySave')).toHaveText(/Saved/);
  const recs = (await dbRecords(page)).filter(r => r.key === 'body');
  expect(recs).toHaveLength(1);
  expect(recs[0].m).toEqual({ bw: 82, waist: 90 });
  expect(recs[0].updatedAt).toBeGreaterThan(0);
  await expect(page.locator('#waistDue')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('body: weekly weight vs waist chart and recomp verdict', async ({ page }) => {
  const errors = await openApp(page);
  const d = await today(page);
  // 5 weeks: weight flat around 82, waist 92 -> 89
  const recs = [];
  [92, 91.5, 90.5, 90, 89].forEach((waist, i) => {
    const date = minusDays(d, (4 - i) * 7);
    recs.push({ id: `body:${date}`, key: 'body', date, ts: 1, updatedAt: 1, kind: 'body', bwUnit: 'kg', m: { bw: 82 + (i % 2 ? 0.4 : -0.2), waist } });
  });
  await putRecords(page, recs);
  await page.reload();
  await page.locator('.nav-tab[data-tab="progress"]').click();
  await page.locator('#dash .d-tab[data-d="body"]').click();
  await expect(page.locator('#recompVerdict')).toHaveAttribute('data-code', 'recomp');
  await expect(page.locator('#recompVerdict')).toContainText('waist -3cm');
  await expect(page.locator('#recompChart polyline')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('nutrition: meals from Claude show with totals, set the day\'s protein, and can be removed', async ({ page }) => {
  const errors = await openApp(page);
  const d = await today(page);
  const now = Date.now();
  await putRecords(page, [
    { id: `protein:${d}`, key: 'protein', date: d, g: 20, ts: now },
    { id: 'meal:a', key: 'meal', kind: 'meal', date: d, ts: now, updatedAt: now, name: 'Lunch', kcal: 650, p: 45, c: 70, f: 18 },
    { id: 'meal:b', key: 'meal', kind: 'meal', date: d, ts: now + 1, updatedAt: now + 1, name: 'Shake', kcal: 200, p: 30, c: 8, f: 3 },
  ]);
  await page.reload();
  await page.locator('.nav-tab[data-tab="habits"]').click();
  await page.locator('#habit .h-tab[data-v="protein"]').click();
  await expect(page.locator('#mealList .meal')).toHaveCount(2);
  await expect(page.locator('#mealTotals')).toContainText('850');
  await expect(page.locator('#proteinToday')).toHaveText(/^75 \//); // meals win over the manual 20 g
  await expect(page.locator('#proteinIn')).toHaveCount(0);
  await page.locator('#mealList .meal').first().locator('.meal-del').click();
  await expect(page.locator('#mealList .meal')).toHaveCount(1);
  await expect(page.locator('#proteinToday')).toHaveText(/^30 \//);
  expect((await dbRecords(page)).find(r => r.id === 'meal:a')).toMatchObject({ deleted: true });
  expect(errors).toEqual([]);
});

test('habits: protein per day with a goal, green when met', async ({ page }) => {
  const errors = await openApp(page);
  await page.locator('.nav-tab[data-tab="habits"]').click();
  await page.locator('#habit .h-tab[data-v="protein"]').click();
  await expect(page.locator('#proteinToday')).toHaveText(/0 \/ 140 g/); // no bodyweight yet: default goal
  await page.locator('#proteinGoalIn').fill('150');
  await page.locator('#proteinGoalSave').click();
  await expect(page.locator('#proteinToday')).toHaveText(/0 \/ 150 g/);
  await page.locator('#proteinIn').fill('120');
  await page.locator('#proteinSave').click();
  await expect(page.locator('#proteinToday')).toHaveText(/120 \/ 150 g/);
  await expect(page.locator('#proteinToday')).toHaveAttribute('data-met', 'false');
  await expect(page.locator('#proteinIn')).toHaveValue('');
  await page.locator('#proteinIn').fill('160'); // correction: total for the day, replaces
  await page.locator('#proteinSave').click();
  await expect(page.locator('#proteinToday')).toHaveAttribute('data-met', 'true');
  await expect(page.locator('#stStreak')).toHaveText('1');

  const d = await today(page);
  const all = await dbRecords(page);
  const p = all.filter(r => r.key === 'protein');
  expect(p).toHaveLength(1);
  expect(p[0]).toMatchObject({ id: `protein:${d}`, date: d, g: 160 });
  expect(p[0].updatedAt).toBeGreaterThan(0);
  expect(all.find(r => r.id === '__protein__')).toMatchObject({ goal: 150 });
  expect(errors).toEqual([]);
});

test('double progression: top of range on all sets suggests more load; 3 flat sessions warn', async ({ page }) => {
  const errors = await openApp(page);
  const card = () => page.locator('#content .ex').nth(1); // bench 3 × 6–8
  await expect(card().locator('.prog-hint')).toHaveCount(0);
  await addSet(card(), { w: 60, r: 6 }); // gives us today's key
  const d = await today(page);
  const key = (await dbRecords(page)).find(r => r.type === 'weight').key;
  const rec = (days, sets) => { const date = minusDays(d, days); return { id: `${key}:${date}`, key, date, ts: 1, updatedAt: 1, type: 'weight', unit: 'kg', sets }; };

  await putRecords(page, [rec(3, [{ w: 60, r: 8 }, { w: 60, r: 8 }, { w: 60, r: 8 }])]);
  await page.reload();
  await expect(card().locator('.prog-hint')).toHaveAttribute('data-kind', 'up');
  await expect(card().locator('.prog-hint')).toContainText('add 2.5 kg');

  // 4 sessions: the last 3 don't beat the first -> stall
  await putRecords(page, [
    rec(12, [{ w: 60, r: 7 }, { w: 60, r: 7 }, { w: 60, r: 7 }]),
    rec(9, [{ w: 60, r: 7 }, { w: 60, r: 6 }, { w: 60, r: 6 }]),
    rec(6, [{ w: 60, r: 7 }, { w: 60, r: 7 }, { w: 60, r: 6 }]),
    rec(3, [{ w: 60, r: 7 }, { w: 60, r: 7 }, { w: 60, r: 7 }]),
  ]);
  await page.reload();
  await expect(card().locator('.prog-hint')).toHaveAttribute('data-kind', 'stall');
  expect(errors).toEqual([]);
});
