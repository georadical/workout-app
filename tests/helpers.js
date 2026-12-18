const { expect } = require('@playwright/test');

/** Open the app and fail the test on any uncaught page error. */
async function openApp(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/workout.html');
  // Flow: date (today by default) -> session -> exercises
  await expect(page.locator('#pickSession')).toBeVisible();
  await page.locator('#tabs .tab').first().click();
  await expect(page.locator('#content .ex').first()).toBeVisible();
  return errors;
}

/** All records in IndexedDB (recompLog / logs). */
function dbRecords(page) {
  return page.evaluate(() => new Promise((res, rej) => {
    const r = indexedDB.open('recompLog');
    r.onerror = () => rej(r.error);
    r.onsuccess = () => {
      const q = r.result.transaction('logs', 'readonly').objectStore('logs').getAll();
      q.onsuccess = () => { r.result.close(); res(q.result); };
    };
  }));
}

/** Local date like the app's localDS(). */
function today(page) {
  return page.evaluate(() => { const x = new Date(); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); });
}

/** A card whose planned sets are all logged is compact: open it (no-op otherwise). */
async function expandCard(card) {
  const c = card.locator('.ex-compact');
  if (await c.count()) await c.click();
  await expect(card.locator('.ex-compact')).toHaveCount(0);
}

/** "Add work" on a card: fill ONE set and save it. mode = BW mode (bw|band|machine|add). */
async function addSet(card, { w, r, sec, mode } = {}) {
  await expandCard(card);
  await card.locator('.logbtn').click();
  const f = card.locator('.set-form');
  if (mode) await f.locator(`.mode-tog [data-m="${mode}"]`).click();
  if (w != null) await f.locator('.w').fill(String(w));
  if (r != null) await f.locator('.r').fill(String(r));
  if (sec != null) await f.locator('.sec').fill(String(sec));
  await f.locator('.save').click();
  await expect(f).toHaveCount(0);
}

module.exports = { openApp, dbRecords, today, addSet, expandCard };
