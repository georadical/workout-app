// Key flows of Recomp 4·D (phase 1 safety net before any refactor or sync work).
const { test, expect } = require('@playwright/test');
const { openApp, dbRecords, today } = require('./helpers');

test('app loads: phases, sessions and 6 exercises, no JS errors', async ({ page }) => {
  const errors = await openApp(page);
  await expect(page.locator('#phases .phase')).toHaveCount(3);
  await expect(page.locator('#tabs .tab')).toHaveCount(4);
  await expect(page.locator('#content .ex')).toHaveCount(6);
  await expect(page.locator('#bottomNav .nav-tab')).toHaveCount(4);
  // Switching session and phase re-renders without errors.
  await page.locator('#tabs .tab').nth(2).click();
  await page.locator('#phases .phase').nth(1).click();
  await expect(page.locator('#content .ex').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('log weight sets, saved to IndexedDB and shown after reload', async ({ page }) => {
  const errors = await openApp(page);
  const card = page.locator('#content .ex').nth(1); // bench (dips open session A)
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
  await expect(page.locator('#content .ex').nth(1).locator('.ex-last')).toContainText('60kg×8');
  expect(errors).toEqual([]);
});

test('second save the same day replaces the first (correction)', async ({ page }) => {
  await openApp(page);
  const card = page.locator('#content .ex').nth(1); // bench (dips open session A)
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
  const card = page.locator('#content .ex').nth(1); // bench (dips open session A)
  await card.locator('.logbtn').click();
  await card.locator('.save').click();
  await expect(card.locator('.save')).toHaveText('Nothing to save');
  expect((await dbRecords(page)).filter(r => r.type)).toHaveLength(0);
});

test('cardio tab: form adapts to modality and estimates calories', async ({ page }) => {
  const errors = await openApp(page);
  // Bodyweight 80 kg logged in Progress feeds the estimate.
  await page.locator('.nav-tab[data-tab="progress"]').click();
  await page.locator('#dash .d-tab[data-d="body"]').click();
  await page.locator('#bodyLogBtn').click();
  await page.locator('#body-log .bm[data-k="bw"]').fill('80');
  await page.locator('#bodySave').click();
  await expect(page.locator('#bodySave')).toHaveText(/Saved/);

  await page.locator('.nav-tab[data-tab="cardio"]').click();
  await expect(page.locator('#content')).toHaveCount(0);
  await expect(page.locator('#cardio-log')).toHaveCount(0); // nothing until a modality is chosen
  await page.locator('#cardioMod').selectOption('burpees');
  await expect(page.locator('#cardio-log .cf[data-k="reps"]')).toBeVisible();
  await expect(page.locator('#cardio-log .cf[data-k="km"]')).toHaveCount(0);
  await page.locator('#cardioMod').selectOption('treadmill');
  await expect(page.locator('#cardio-log .cf[data-k="reps"]')).toHaveCount(0);
  await page.locator('#cardio-log .cf[data-k="min"]').fill('30');
  await page.locator('#cardio-log .cf[data-k="km"]').fill('3');
  await page.locator('#cardio-log .cf[data-k="incline"]').fill('5');
  // 6 km/h, 5 % -> ACSM walking 22.5 ml/kg/min x 80 kg x 30 min = 270 kcal
  await expect(page.locator('#kcalEst')).toContainText('270');
  await page.locator('#cardioSave').click();
  await expect(page.locator('#cardioSave')).toHaveText(/Saved/);

  const recs = (await dbRecords(page)).filter(r => r.kind === 'cardio');
  expect(recs).toHaveLength(1);
  expect(recs[0]).toMatchObject({ key: 'cardio:log', modality: 'treadmill', fields: { min: 30, km: 3, incline: 5 }, bwKg: 80, kcal: 270, kcalEst: 270, kcalSrc: 'est' });
  expect(recs[0].id).toMatch(/^cardio:log:/);
  expect(recs[0].updatedAt).toBe(recs[0].ts);
  await expect(page.locator('#cWkKcal')).toHaveText('270');
  await expect(page.locator('#cardioList .c-item')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('cardio: bike by power, machine kcal overrides the estimate', async ({ page }) => {
  await openApp(page);
  await page.locator('.nav-tab[data-tab="cardio"]').click();
  await page.locator('#cardioMod').selectOption('bike');
  await page.locator('#cardio-log .cf[data-k="min"]').fill('20');
  await expect(page.locator('#kcalEst')).toContainText('Enter your weight');
  await page.locator('#cardioBw').fill('70');
  await page.locator('#cardio-log .cf[data-k="watts"]').fill('100');
  await expect(page.locator('#kcalEst')).toContainText('159');
  await page.locator('#cardio-log .cf[data-k="kcalDevice"]').fill('180');
  await page.locator('#cardioSave').click();
  await expect(page.locator('#cardioSave')).toHaveText(/Saved/);
  const [rec] = (await dbRecords(page)).filter(r => r.kind === 'cardio');
  expect(rec).toMatchObject({ modality: 'bike', kcal: 180, kcalEst: 159, kcalSrc: 'device', bwKg: 70 });
  expect(rec.fields.kcalDevice).toBeUndefined();
  // Two bouts the same day are two records.
  await page.locator('#cardio-log .cf[data-k="min"]').fill('10');
  await page.locator('#cardioSave').click();
  await expect(page.locator('#cardioList .c-item')).toHaveCount(2);
});

test('log body metrics from the dashboard', async ({ page }) => {
  await openApp(page);
  await page.locator('.nav-tab[data-tab="progress"]').click();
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
  const card = page.locator('#content .ex').nth(1); // bench (dips open session A)
  await card.locator('.logbtn').click();
  await card.locator('.setrow .w').first().fill('40');
  await card.locator('.setrow .r').first().fill('10');
  await card.locator('.save').click();
  await expect(card.locator('.save')).toHaveText(/Saved/);
  await page.locator('.nav-tab[data-tab="habits"]').click();
  await expect(page.locator('#stWeek')).toHaveText('1');
  await expect(page.locator('#stStreak')).toHaveText('1');
});

test('timer opens, rest timer starts and closes without errors', async ({ page }) => {
  const errors = await openApp(page);
  await page.locator('#fab').click();
  await expect(page.locator('#timer')).toBeVisible();
  await expect(page.locator('[data-mode]')).toHaveText(['Rest', 'Intervals']);
  await page.locator('#tStart').click();
  await expect(page.locator('#tTime')).not.toHaveText('00:00');
  await page.locator('#tReset').click();
  await page.locator('#tClose').click();
  expect(errors).toEqual([]);
});

test('HIIT preset: finishing the intervals saves a HIIT cardio record', async ({ page }) => {
  await page.clock.install();
  await openApp(page);
  await page.locator('#fab').click();
  await page.locator('[data-mode="int"]').click();
  await page.locator('#hiitPreset').click();
  await expect(page.locator('#hiitNote')).toBeVisible();
  await page.locator('#tStart').click();
  // Jump phase by phase: prep + 10 work + 9 rest.
  for (let i = 0; i < 22; i++) await page.clock.fastForward(31_000);
  await expect(page.locator('#tTag')).toHaveText('Saved!');
  await expect.poll(async () => (await dbRecords(page)).filter(r => r.modality === 'hiit').length).toBe(1);
  const rec = (await dbRecords(page)).find(r => r.modality === 'hiit');
  expect(rec.key).toBe('cardio:log');
  expect(rec.fields).toEqual({ min: 10 });
});

test('changing the HIIT preset turns off the automatic save', async ({ page }) => {
  await openApp(page);
  await page.locator('#fab').click();
  await page.locator('[data-mode="int"]').click();
  await page.locator('#hiitPreset').click();
  await page.locator('#tabataPreset').click();
  await expect(page.locator('#hiitNote')).toHaveCount(0);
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
  const card = page.locator('#content .ex').nth(1); // bench (dips open session A)
  await card.locator('.logbtn').click();
  await card.locator('.setrow .w').first().fill('42');
  await card.locator('.setrow .r').first().fill('9');
  await card.locator('.save').click();
  await expect(card.locator('.save')).toHaveText(/Saved/);
  await page.goto('/classic.html');
  await expect(page.locator('#content .ex').nth(1).locator('.ex-last')).toContainText('42kg×9');
});

test('recomp program: legs twice a week and M3 compounds at 4-6 reps', async ({ page }) => {
  const errors = await openApp(page);
  // Session D: skills + calisthenics + leg work
  await page.locator('#tabs .tab').nth(3).click();
  await expect(page.locator('#content .ex')).toHaveCount(8);
  await expect(page.locator('#content .ex-name')).toContainText(['Bulgarian split squat', 'Barbell hip thrust', 'Lateral / side raises']);
  // Session C: Romanian deadlift replaces lunges
  await page.locator('#tabs .tab').nth(2).click();
  await expect(page.locator('#content .ex').nth(2).locator('.ex-name')).toContainText('Romanian deadlift');
  // M3 deadlift on B: 4-6 reps, RIR 1
  await page.locator('#phases .phase').nth(2).click();
  await page.locator('#tabs .tab').nth(1).click();
  await expect(page.locator('#content .ex').nth(1).locator('.ex-rx')).toContainText('4–6 @ RIR 1');
  expect(errors).toEqual([]);
});
