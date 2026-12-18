// Key flows of Recomp 4·D (phase 1 safety net before any refactor or sync work).
const { test, expect } = require('@playwright/test');
const { openApp, dbRecords, today, addSet } = require('./helpers');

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

test('add work set by set, saved to IndexedDB and shown after reload', async ({ page }) => {
  const errors = await openApp(page);
  const card = page.locator('#content .ex').nth(1); // bench (dips open session A)
  await expect(card.locator('.logged-set')).toHaveCount(0); // starts empty
  await card.locator('.logbtn').click();
  await expect(card.locator('.set-form .setrow')).toHaveCount(1); // one set at a time
  await card.locator('.set-form .cancel').click();
  await addSet(card, { w: 60, r: 8 });
  await expect(card.locator('.logged-set')).toHaveText([/Set 1\s*60kg×8/]);
  await addSet(card, { w: 60, r: 7 });
  await expect(card.locator('.logged-set')).toHaveCount(2);

  const d = await today(page);
  const recs = (await dbRecords(page)).filter(r => r.type === 'weight');
  expect(recs).toHaveLength(1);
  expect(recs[0]).toMatchObject({ date: d, unit: 'kg', sets: [{ w: 60, r: 8 }, { w: 60, r: 7 }] });
  expect(recs[0].id).toBe(`${recs[0].key}:${d}`);

  // Reload: today has work in session A, so it opens directly with the logged sets.
  await page.reload();
  await expect(page.locator('#content .ex').nth(1).locator('.logged-set')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('delete a logged set', async ({ page }) => {
  await openApp(page);
  const card = page.locator('#content .ex').nth(1);
  await addSet(card, { w: 50, r: 5 });
  await addSet(card, { w: 55, r: 5 });
  await card.locator('.logged-set').first().locator('.rmset').click();
  await expect(card.locator('.logged-set')).toHaveText([/Set 1\s*55kg×5/]);
  const recs = (await dbRecords(page)).filter(r => r.type === 'weight');
  expect(recs).toHaveLength(1);
  expect(recs[0].sets).toEqual([{ w: 55, r: 5 }]);
});

test('empty set is not saved', async ({ page }) => {
  await openApp(page);
  const card = page.locator('#content .ex').nth(1);
  await card.locator('.logbtn').click();
  await card.locator('.set-form .save').click();
  await expect(card.locator('.set-form')).toContainText('Fill in the set first');
  expect((await dbRecords(page)).filter(r => r.type)).toHaveLength(0);
});

test('pick an earlier date: empty session, previous work only as "last"', async ({ page }) => {
  await openApp(page);
  // log on yesterday
  await page.locator('#dateBar [aria-label="Previous day"]').click();
  await expect(page.locator('#dateLabel')).toContainText('Yesterday');
  await expect(page.locator('#pickSession')).toBeVisible(); // nothing logged that day yet
  await page.locator('#tabs .tab').first().click();
  const card = page.locator('#content .ex').nth(1);
  await addSet(card, { w: 60, r: 8 });
  const recs = (await dbRecords(page)).filter(r => r.type === 'weight');
  expect(recs[0].date).not.toBe(await today(page));
  // back to today: session must be picked, exercises start empty
  await page.locator('#dateBar [aria-label="Next day"]').click();
  await expect(page.locator('#dateLabel')).toContainText('Today');
  await expect(page.locator('#pickSession')).toBeVisible();
  await page.locator('#tabs .tab').first().click();
  await expect(card.locator('.logged-set')).toHaveCount(0);
  await expect(card.locator('.ex-last')).toContainText('60kg×8');
  await card.locator('.logbtn').click();
  await expect(card.locator('.set-form .w')).toHaveValue('');
  // going back to yesterday opens session A with its sets
  await page.locator('#dateBar [aria-label="Previous day"]').click();
  await expect(card.locator('.logged-set')).toHaveCount(1);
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
  await addSet(card, { w: 40, r: 10 });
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

test('old /classic.html link redirects to the app', async ({ page }) => {
  await page.goto('/classic.html');
  await expect(page).toHaveURL(/\/workout\.html$/);
  await expect(page.locator('#content')).toBeVisible();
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

test('weight field shows what to log (bar total, one dumbbell, added load)', async ({ page }) => {
  await openApp(page);
  const bench = page.locator('#content .ex').nth(1);
  await bench.locator('.logbtn').click();
  await expect(bench.locator('.w-hint')).toHaveText('Total, bar included');
  const dips = page.locator('#content .ex').first();
  await dips.locator('.logbtn').click();
  await expect(dips.locator('.w-hint')).toHaveCount(0); // bodyweight: no load field
  await dips.locator('.mode-tog [data-m="add"]').click();
  await expect(dips.locator('.w-hint')).toHaveText('Added load only');
});

test('after saving a set the same card stays on screen; a finished card turns compact and can expand', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await openApp(page);
  const card = page.locator('#content .ex').nth(1); // bench (weight)
  await card.locator('.logbtn').scrollIntoViewIfNeeded();
  await addSet(card, { w: 40, r: 10 });
  await expect(card).toBeInViewport();
  await expect(card.locator('.set-count')).toHaveText(/1\/\d/);
  const plan = Number((await card.locator('.set-count').textContent()).split('/')[1]);
  for (let i = 1; i < plan; i++) await addSet(card, { w: 40, r: 10 });
  // done: compact, green, still on screen
  await expect(card).toHaveAttribute('data-done', 'true');
  await expect(card.locator('.ex-compact')).toBeVisible();
  await expect(card.locator('.logbtn')).toHaveCount(0);
  await expect(card).toBeInViewport();
  // expand again to add an extra set, then collapse
  await card.locator('.ex-compact').click();
  await expect(card.locator('.logged-set')).toHaveCount(plan);
  await card.locator('.collapse-btn').click();
  await expect(card.locator('.ex-compact')).toBeVisible();
  await card.locator('.ex-compact').click();
  await addSet(card, { w: 40, r: 8 });
  await expect(card.locator('.ex-compact .tabular').last()).toHaveText(`${plan + 1}/${plan}`);
});
