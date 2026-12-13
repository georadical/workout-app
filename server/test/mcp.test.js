// node --test server/test  — MCP connector: OAuth flow and read-only tools.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server');

const TOKEN = 'test-token-123';
const quiet = { info() {}, error() {} };

async function start(token = TOKEN) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'recomp-mcp-'));
  const server = createServer({ dataDir, token, log: quiet });
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, stop: () => new Promise((r) => server.close(r)) };
}

const today = new Date().toISOString().slice(0, 10);
const RECORDS = [
  { id: `2026-Q4:M1:A:bench:${today}`, key: '2026-Q4:M1:A:bench', date: today, ts: 2, type: 'weight', unit: 'kg', sets: [{ w: 60, r: 8 }, { w: 60, r: 7 }] },
  { id: `2026-Q4:M1:A:pullup:${today}`, key: '2026-Q4:M1:A:pullup', date: today, ts: 3, type: 'bw', unit: 'kg', sets: [{ m: 'add', w: 5, r: 6 }, { m: 'bw', r: 8 }] },
  { id: 'cardio:log:x1', key: 'cardio:log', kind: 'cardio', date: today, ts: 4, modality: 'bike', fields: { min: 20, watts: 150 }, kcal: 210.4, kcalSrc: 'est' },
  { id: `body:${today}`, key: 'body', date: today, ts: 5, kind: 'body', bwUnit: 'kg', m: { bw: 84, waist: 92 } },
  { id: `protein:${today}`, key: 'protein', date: today, g: 150, ts: 6 },
  { id: '__protein__', key: '__protein__', goal: 150, ts: 7 },
  { id: '__settings__', key: '__settings__', cycle: '2026-Q4', ts: 8 },
];

async function seed(base) {
  const r = await fetch(base + '/api/changes', { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ records: RECORDS }) });
  assert.equal((await r.json()).applied, RECORDS.length);
}

function rpcCall(base, auth) {
  let id = 0;
  return async (method, params) => {
    const r = await fetch(base + '/mcp', {
      method: 'POST',
      headers: { Authorization: auth, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
    });
    assert.equal(r.status, 200);
    return (await r.json()).result;
  };
}

test('/mcp without credentials points to the OAuth metadata', async () => {
  const s = await start();
  const r = await fetch(s.base + '/mcp', { method: 'POST', body: '{}' });
  assert.equal(r.status, 401);
  assert.match(r.headers.get('www-authenticate'), /resource_metadata=".*\/\.well-known\/oauth-protected-resource\/mcp"/);
  const prm = await (await fetch(s.base + '/.well-known/oauth-protected-resource/mcp')).json();
  assert.equal(prm.resource, s.base + '/mcp');
  const as = await (await fetch(prm.authorization_servers[0] + '/.well-known/oauth-authorization-server')).json();
  assert.deepEqual(as.code_challenge_methods_supported, ['S256']);
  assert.ok(as.registration_endpoint);
  await s.stop();
});

test('/mcp is disabled without SYNC_TOKEN', async () => {
  const s = await start(null);
  assert.equal((await fetch(s.base + '/mcp', { method: 'POST', body: '{}' })).status, 503);
  await s.stop();
});

test('full OAuth flow: register, consent with SYNC_TOKEN, PKCE, refresh', async () => {
  const s = await start();
  const redirect = 'https://claude.ai/api/mcp/auth_callback';
  const reg = await (await fetch(s.base + '/oauth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_name: 'Claude', redirect_uris: [redirect] }) })).json();
  assert.ok(reg.client_id);
  // Non-https redirect is rejected.
  assert.equal((await fetch(s.base + '/oauth/register', { method: 'POST', body: JSON.stringify({ redirect_uris: ['http://evil.example/cb'] }) })).status, 400);

  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const q = { response_type: 'code', client_id: reg.client_id, redirect_uri: redirect, state: 'st1', code_challenge: challenge, code_challenge_method: 'S256' };
  const page = await fetch(s.base + '/oauth/authorize?' + new URLSearchParams(q));
  assert.equal(page.status, 200);
  // Rendered as a page, also after other responses that share header constants.
  assert.equal(page.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.match(await page.text(), /anotar comidas/);
  // Unregistered redirect_uri never redirects.
  assert.equal((await fetch(s.base + '/oauth/authorize?' + new URLSearchParams({ ...q, redirect_uri: 'https://evil.example/cb' }), { redirect: 'manual' })).status, 400);

  const post = (password) => fetch(s.base + '/oauth/authorize', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ...q, password }) });
  assert.equal((await post('wrong')).status, 401);
  const ok = await post(TOKEN);
  assert.equal(ok.status, 302);
  const loc = new URL(ok.headers.get('location'));
  assert.equal(loc.origin + loc.pathname, redirect);
  assert.equal(loc.searchParams.get('state'), 'st1');
  const code = loc.searchParams.get('code');

  const tok = (body) => fetch(s.base + '/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
  assert.equal((await tok({ grant_type: 'authorization_code', code, redirect_uri: redirect, client_id: reg.client_id, code_verifier: 'nope' })).status, 400);
  // The code was burned by the failed attempt; get a fresh one.
  const code2 = new URL((await post(TOKEN)).headers.get('location')).searchParams.get('code');
  const t = await (await tok({ grant_type: 'authorization_code', code: code2, redirect_uri: redirect, client_id: reg.client_id, code_verifier: verifier })).json();
  assert.ok(t.access_token && t.refresh_token);
  assert.equal(t.token_type, 'Bearer');

  const call = rpcCall(s.base, `Bearer ${t.access_token}`);
  assert.ok((await call('tools/list')).tools.length >= 5);

  // Refresh rotates: the old refresh token stops working.
  const t2 = await (await tok({ grant_type: 'refresh_token', refresh_token: t.refresh_token, client_id: reg.client_id })).json();
  assert.ok(t2.access_token);
  assert.equal((await tok({ grant_type: 'refresh_token', refresh_token: t.refresh_token, client_id: reg.client_id })).status, 400);
  await s.stop();
});

test('MCP handshake and read-only tools (static bearer)', async () => {
  const s = await start();
  await seed(s.base);
  const call = rpcCall(s.base, `Bearer ${TOKEN}`);

  const init = await call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
  assert.equal(init.protocolVersion, '2025-06-18');
  assert.ok(init.capabilities.tools);
  const n = await fetch(s.base + '/mcp', { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) });
  assert.equal(n.status, 202);

  const { tools } = await call('tools/list');
  // Only the food log can be written.
  assert.deepEqual(tools.filter((t) => !t.annotations.readOnlyHint).map((t) => t.name).sort(), ['delete_meal', 'log_meal']);
  const run = async (name, args = {}) => JSON.parse((await call('tools/call', { name, arguments: args })).content[0].text);

  const ov = await run('get_overview');
  assert.equal(ov.cycle, '2026-Q4');
  assert.equal(ov.lastWorkoutDate, today);
  assert.deepEqual(ov.latestWaist, { date: today, cm: 92 });
  assert.equal(ov.protein.goalG, 150);

  const w = await run('get_workouts');
  assert.equal(w.days[0].sessions[0].exercises.length, 2);
  const bench = w.days[0].sessions[0].exercises.find((e) => e.exercise === 'bench');
  assert.equal(bench.bestE1rm, 76);
  assert.deepEqual(w.days[0].sessions[0].exercises.find((e) => e.exercise === 'pullup').sets[0], { reps: 6, mode: 'add', load: 5, unit: 'kg' });

  assert.equal((await run('list_exercises')).exercises.length, 2);
  assert.equal((await run('get_exercise_history', { exercise: 'bench' })).sessions.length, 1);
  assert.equal((await run('get_body_metrics')).weekly[0].waistCm, 92);
  assert.equal((await run('get_protein')).daysMetGoal, 1);
  const c = await run('get_cardio');
  assert.equal(c.totals.minutes, 20);
  assert.equal(c.bouts[0].modality, 'bike');

  const bad = await call('tools/call', { name: 'nope' });
  assert.equal(bad, undefined); // JSON-RPC error, no result
  await s.stop();
});

test('food log: log_meal writes a synced record, protein follows the meals, delete_meal removes', async () => {
  const s = await start();
  await seed(s.base);
  const call = rpcCall(s.base, `Bearer ${TOKEN}`);
  const run = async (name, args = {}) => {
    const r = await call('tools/call', { name, arguments: args });
    if (r.isError) throw new Error(r.content[0].text);
    return JSON.parse(r.content[0].text);
  };
  const a = await run('log_meal', { date: today, name: 'Lunch', kcal: 650, protein_g: 45, carbs_g: 70, fat_g: 18, items: [{ name: 'Chicken', amount: '150 g', kcal: 250, protein_g: 40 }] });
  assert.match(a.saved.id, /^meal:/);
  await run('log_meal', { date: today, name: 'Shake', kcal: 200, protein_g: 30, carbs_g: 8, fat_g: 3 });
  const n = await run('get_nutrition');
  assert.deepEqual(n.days[0].totals, { kcal: 850, protein_g: 75, carbs_g: 78, fat_g: 21 });
  // Meals replace the manual 150 g total for that day.
  assert.equal((await run('get_protein')).days.find((d) => d.date === today).g, 75);

  // The phone gets the meal through the normal sync feed, in the app's shape.
  const feed = await (await fetch(s.base + '/api/changes?since=0', { headers: { Authorization: `Bearer ${TOKEN}` } })).json();
  const rec = feed.records.find((r) => r.id === a.saved.id);
  assert.equal(rec.key, 'meal');
  assert.equal(rec.p, 45);
  assert.ok(rec.updatedAt > 0);

  const d = await run('delete_meal', { id: a.saved.id });
  assert.equal(d.dayTotals.protein_g, 30);
  assert.equal((await run('get_nutrition')).days[0].meals.length, 1);

  // Bad input is reported as a tool error, nothing saved.
  const bad = await call('tools/call', { name: 'log_meal', arguments: { date: 'today', name: 'x', kcal: 1, protein_g: 1, carbs_g: 1, fat_g: 1 } });
  assert.equal(bad.isError, true);
  const neg = await call('tools/call', { name: 'log_meal', arguments: { date: today, name: 'x', kcal: -5, protein_g: 1, carbs_g: 1, fat_g: 1 } });
  assert.equal(neg.isError, true);
  await s.stop();
});
