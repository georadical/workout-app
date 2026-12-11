// Phase 3: automatic sync between devices through the server (/api/changes).
const { test, expect } = require('@playwright/test');
const { openApp, dbRecords, addSet } = require('./helpers');

const TOKEN = 'e2e-token'; // set for the test server in playwright.config.js
test.describe.configure({ mode: 'serial' });

async function connect(page, token = TOKEN) {
  await page.locator('#gearBtn').click();
  await page.locator('#syncToken').fill(token);
  await page.locator('#syncSave').click();
}
const closeSheet = page => page.keyboard.press('Escape');
const byId = async (page, id) => (await dbRecords(page)).find(r => r.id === id);

test('a set logged on one device shows up on another', async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  await openApp(a);
  await connect(a);
  await expect(a.locator('#syncStatus')).toContainText('Synced ✓');
  await closeSheet(a);
  const card = a.locator('#content .ex').nth(1);
  await addSet(card, { w: 101.5, r: 3 });
  const rec = (await dbRecords(a)).find(r => r.type === 'weight' && r.sets?.[0]?.w === 101.5);
  expect(rec.updatedAt).toBeGreaterThan(0);
  // pushed automatically shortly after saving
  await a.locator('#gearBtn').click();
  await expect(a.locator('#syncStatus')).toHaveText(/^Synced ✓ [^·]+$/, { timeout: 10_000 }); // nothing pending

  const b = await (await browser.newContext()).newPage();
  await openApp(b);
  await connect(b);
  await expect(b.locator('#syncStatus')).toContainText('Synced ✓');
  expect((await byId(b, rec.id)).sets).toEqual([{ w: 101.5, r: 3 }]);
  await closeSheet(b);
  await b.reload();  // today now has work in that session, so it opens with the synced set
  await expect(b.locator('#content .ex').nth(1).locator('.logged-set')).toHaveText([/101\.5kg×3/]);

  // the newest edit wins: B adds a set, A picks it up on its next sync
  await addSet(b.locator('#content .ex').nth(1), { w: 102.5, r: 2 });
  await expect.poll(async () => (await byId(b, rec.id)).sets.length).toBe(2);
  await b.locator('#gearBtn').click();
  await expect(b.locator('#syncStatus')).toHaveText(/^Synced ✓ [^·]+$/, { timeout: 10_000 }); // B pushed
  await a.locator('#syncNow').click();
  await expect.poll(async () => (await byId(a, rec.id))?.sets?.length, { timeout: 10_000 }).toBe(2);
});

test('works offline and catches up when the connection returns', async ({ browser }) => {
  const ctx = await browser.newContext();
  const a = await ctx.newPage();
  await openApp(a);
  await connect(a);
  await expect(a.locator('#syncStatus')).toContainText('Synced ✓');
  await closeSheet(a);

  await ctx.setOffline(true);
  await addSet(a.locator('#content .ex').nth(2), { w: 33.5, r: 4 });
  await a.locator('#gearBtn').click();
  await expect(a.locator('#syncStatus')).toContainText('1 pending', { timeout: 10_000 });

  await ctx.setOffline(false);
  await a.locator('#syncNow').click();
  await expect(a.locator('#syncStatus')).toHaveText(/^Synced ✓ [^·]+$/, { timeout: 10_000 });
  const rec = (await dbRecords(a)).find(r => r.sets?.[0]?.w === 33.5);
  const res = await a.request.get(`/api/changes?since=0`, { headers: { Authorization: `Bearer ${TOKEN}` } });
  const server = (await res.json()).records.find(r => r.id === rec.id);
  expect(server.sets).toEqual([{ w: 33.5, r: 4 }]);
});

test('a wrong token is reported and nothing breaks', async ({ page }) => {
  const errors = await openApp(page);
  await connect(page, 'not-the-token');
  await expect(page.locator('#syncStatus')).toContainText('Wrong token');
  await expect(page.locator('#syncToken')).toBeVisible(); // can fix it right there
  await closeSheet(page);
  await addSet(page.locator('#content .ex').nth(1), { w: 10, r: 1 });
  expect((await dbRecords(page)).filter(r => r.type === 'weight')).toHaveLength(1);
  expect(errors).toEqual([]);
});
