// node --test server/test  — API and static serving.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server');

const TOKEN = 'test-token-123';
const quiet = { info() {}, error() {} };

async function start(opts = {}) {
  const dataDir = opts.dataDir || fs.mkdtempSync(path.join(os.tmpdir(), 'recomp-'));
  const server = createServer({ dataDir, token: 'token' in opts ? opts.token : TOKEN, log: quiet });
  await new Promise(r => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (p, { method = 'GET', body, token = TOKEN } = {}) => fetch(base + p, {
    method, body: body && JSON.stringify(body),
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
  });
  return { server, base, call, dataDir, stop: () => new Promise(r => server.close(r)) };
}

const backup = JSON.parse(fs.readFileSync(path.join(__dirname, '../../tests/fixtures/backup-schema1.json'), 'utf8'));

test('serves the app files with no-cache on HTML and SW', async () => {
  const s = await start();
  for (const p of ['/', '/workout.html', '/upload.html', '/sw.js', '/manifest.webmanifest', '/icon-192.png']) {
    const r = await s.call(p, { token: null });
    assert.equal(r.status, 200, p);
  }
  assert.equal((await s.call('/workout.html')).headers.get('cache-control'), 'no-cache');
  assert.equal((await s.call('/icon-192.png')).headers.get('cache-control'), null);
  await s.stop();
});

test('never serves server code, database or other repo files', async () => {
  const s = await start();
  for (const p of ['/server/server.js', '/data/recomp.db', '/package.json', '/HANDOFF.md', '/../etc/passwd', '/.git/config']) {
    assert.equal((await s.call(p)).status, 404, p);
  }
  await s.stop();
});

test('API requires the token', async () => {
  const s = await start();
  assert.equal((await s.call('/api/health', { token: null })).status, 200);
  assert.equal((await s.call('/api/changes', { token: null })).status, 401);
  assert.equal((await s.call('/api/changes', { token: 'wrong' })).status, 401);
  assert.equal((await s.call('/api/changes')).status, 200);
  await s.stop();
});

test('API is disabled without SYNC_TOKEN but the app is still served', async () => {
  const s = await start({ token: undefined });
  assert.equal((await s.call('/api/changes')).status, 503);
  assert.equal((await s.call('/workout.html')).status, 200);
  await s.stop();
});

test('import a schema:1 backup, then export returns the same records', async () => {
  const s = await start();
  const r = await (await s.call('/api/import', { method: 'POST', body: backup })).json();
  assert.equal(r.applied, 3);
  const exp = await (await s.call('/api/export')).json();
  assert.equal(exp.app, 'recomp4d');
  assert.equal(exp.schema, 1);
  assert.deepEqual(exp.logs.map(x => x.id).sort(), backup.logs.map(x => x.id).sort());
  assert.deepEqual(exp.logs.find(x => x.key === 'body'), backup.logs.find(x => x.key === 'body'));
  // Importing twice is harmless.
  const again = await (await s.call('/api/import', { method: 'POST', body: backup })).json();
  assert.equal((await (await s.call('/api/stats')).json()).records, 3);
  assert.equal(again.invalid, 0);
  await s.stop();
});

test('rejects things that are not a backup', async () => {
  const s = await start();
  assert.equal((await s.call('/api/import', { method: 'POST', body: { logs: [] } })).status, 400);
  const bad = await fetch(s.base + '/api/import', { method: 'POST', body: '{nope', headers: { Authorization: `Bearer ${TOKEN}` } });
  assert.equal(bad.status, 400);
  await s.stop();
});

test('changes feed: cursor and last write wins', async () => {
  const s = await start();
  const rec = { id: 'k:2026-12-01', key: 'k', ts: 1000, sets: [{ w: 50, r: 5 }] };
  let r = await (await s.call('/api/changes', { method: 'POST', body: { records: [rec] } })).json();
  assert.equal(r.applied, 1);
  const c1 = r.cursor;

  // Older copy (e.g. from a stale phone) does not overwrite.
  r = await (await s.call('/api/changes', { method: 'POST', body: { records: [{ ...rec, ts: 500, sets: [] }] } })).json();
  assert.equal(r.skipped, 1);

  // Nothing new since c1.
  let feed = await (await s.call(`/api/changes?since=${c1}`)).json();
  assert.equal(feed.records.length, 0);

  // Newer copy wins and shows up in the feed.
  await s.call('/api/changes', { method: 'POST', body: { records: [{ ...rec, updatedAt: 2000, sets: [{ w: 55, r: 5 }] }] } });
  feed = await (await s.call(`/api/changes?since=${c1}`)).json();
  assert.equal(feed.records.length, 1);
  assert.equal(feed.records[0].sets[0].w, 55);
  assert.ok(feed.cursor > c1);

  // Full feed from 0 has one copy per id.
  feed = await (await s.call('/api/changes?since=0')).json();
  assert.equal(feed.records.length, 1);
  await s.stop();
});

test('data survives a restart (same data dir)', async () => {
  const s1 = await start();
  await s1.call('/api/import', { method: 'POST', body: backup });
  await s1.stop();
  const s2 = await start({ dataDir: s1.dataDir });
  assert.equal((await (await s2.call('/api/stats')).json()).records, 3);
  await s2.stop();
});
