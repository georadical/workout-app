const { expect } = require('@playwright/test');

/** Open the app and fail the test on any uncaught page error. */
async function openApp(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/workout.html');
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

module.exports = { openApp, dbRecords, today };
