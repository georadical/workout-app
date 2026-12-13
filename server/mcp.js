// MCP connector for Claude (claude.ai custom connectors, Claude Duet, Claude Code).
// Remote MCP over Streamable HTTP at POST /mcp, stateless, JSON responses only.
//
// Auth (either one):
//   - OAuth 2.1 (what claude.ai uses): discovery under /.well-known, dynamic client
//     registration, authorization code + PKCE S256, refresh tokens. The consent page
//     asks for SYNC_TOKEN, so only its owner can approve a connection.
//   - Static header `Authorization: Bearer <SYNC_TOKEN>` (Claude Code, scripts).
//
// Tools read the same SQLite store the app syncs to. The only writes are the food
// log (log_meal / delete_meal); the phone picks new meals up on its next sync.
'use strict';
const crypto = require('node:crypto');

const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];
const ACCESS_TTL = 60 * 60 * 1000;            // 1 h
const REFRESH_TTL = 90 * 24 * 60 * 60 * 1000;  // 90 days
const CODE_TTL = 10 * 60 * 1000;
const MAX_CLIENTS = 100;

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const rand = () => crypto.randomBytes(32).toString('base64url');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function okRedirect(u) {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' || (x.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(x.hostname));
  } catch { return false; }
}

/* ------------------------------------------------------------------ data */

const todayUTC = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const LB = 2.20462;
const toKg = (v, unit) => (unit === 'lb' ? v / LB : v);
const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);

function range(args, defDays = 30) {
  const from = DATE.test(args.from || '') ? args.from : daysAgo(defDays);
  const to = DATE.test(args.to || '') ? args.to : todayUTC();
  return { from, to, in: (d) => !!d && d >= from && d <= to };
}

const isMeta = (r) => String(r.id).startsWith('__');
const isCardio = (r) => String(r.key).startsWith('cardio:');
const isStrength = (r) => !isMeta(r) && !isCardio(r) && Array.isArray(r.sets) && r.sets.length > 0 && !!r.date;

/** key = [add:]cycle:phase:session:exerciseId */
function parseKey(key) {
  const extra = String(key).startsWith('add:');
  const [cycle, phase, session, ...ex] = String(key).replace(/^add:/, '').split(':');
  return { cycle, phase, session, exercise: ex.join(':'), extra };
}

function fmtSets(r) {
  const unit = r.unit || 'kg';
  return (r.sets || []).map((s) => {
    const o = { reps: s.r ?? null };
    if (r.type === 'bw') { o.mode = s.m || 'bw'; if (s.w) o.load = s.w; }
    else if (s.w != null) o.weight = s.w;
    if (s.sec != null) o.sec = s.sec;
    return o;
  }).map((o) => ({ ...o, unit: o.weight != null || o.load != null ? unit : undefined }));
}

const e1rm = (w, r) => w * (1 + (r || 0) / 30); // Epley

/* Meals (same shape as web/src/lib/nutrition.ts). Removed meals are tombstones. */
const isMeal = (r) => r.key === 'meal' && !r.deleted && !!r.date;
const sumMacros = (ms) => {
  const t = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 };
  ms.forEach((m) => { t.kcal += +m.kcal || 0; t.protein_g += +m.p || 0; t.carbs_g += +m.c || 0; t.fat_g += +m.f || 0; });
  return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Math.round(v)]));
};
const mealOut = (m) => ({ id: m.id, name: m.name, kcal: m.kcal, protein_g: m.p, carbs_g: m.c, fat_g: m.f, ...(m.items ? { items: m.items } : {}), loggedAt: new Date(m.ts).toISOString() });
/** Protein per day, like the app: sum of meals on days with meals, else the manual total. */
function proteinByDay(all) {
  const out = {};
  all.filter((r) => r.key === 'protein' && r.date && r.g != null).forEach((r) => (out[r.date] = +r.g));
  const fromMeals = {};
  all.filter(isMeal).forEach((m) => (fromMeals[m.date] = (fromMeals[m.date] || 0) + (+m.p || 0)));
  for (const d in fromMeals) out[d] = Math.round(fromMeals[d]);
  return out;
}
const num = (v, name, max) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > max) throw new Error(`${name} must be a number between 0 and ${max}`);
  return Math.round(n * 10) / 10;
};
const MACRO_PROPS = {
  kcal: { type: 'number', minimum: 0, description: 'Energy, kcal' },
  protein_g: { type: 'number', minimum: 0 },
  carbs_g: { type: 'number', minimum: 0 },
  fat_g: { type: 'number', minimum: 0 },
};

function strengthEntry(r) {
  const k = parseKey(r.key);
  const e = { exercise: k.exercise, type: r.type || 'weight', sets: fmtSets(r) };
  if (k.extra) e.extra = true;
  if (r.type === 'weight') {
    const best = Math.max(0, ...(r.sets || []).map((s) => e1rm(+s.w || 0, s.r)));
    if (best) { e.bestE1rm = r1(best); e.unit = r.unit || 'kg'; }
  }
  return e;
}

const TOOLS = [
  {
    name: 'get_overview',
    title: 'Overview',
    description: 'Snapshot of the Recomp 4·D workout log: current cycle, last workout, latest bodyweight and waist, protein goal and today\'s protein, record counts. Start here.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run(all) {
      const strength = all.filter(isStrength);
      const lastW = strength.map((r) => r.date).sort().pop() || null;
      const body = all.filter((r) => r.key === 'body' && r.date && r.m).sort((a, b) => (a.date < b.date ? -1 : 1));
      const lastOf = (k) => { for (let i = body.length - 1; i >= 0; i--) if (body[i].m[k] != null) return body[i]; return null; };
      const bw = lastOf('bw'), waist = lastOf('waist');
      const settings = all.find((r) => r.id === '__settings__');
      const goal = all.find((r) => r.id === '__protein__')?.goal ?? null;
      const today = proteinByDay(all)[todayUTC()];
      return {
        cycle: settings?.cycle ?? null,
        lastWorkoutDate: lastW,
        workoutDaysLast30: new Set(strength.filter((r) => r.date >= daysAgo(30)).map((r) => r.date)).size,
        latestBodyweight: bw ? { date: bw.date, value: bw.m.bw, unit: bw.bwUnit || 'kg' } : null,
        latestWaist: waist ? { date: waist.date, cm: waist.m.waist } : null,
        protein: { goalG: goal, todayUTC: todayUTC(), todayG: today ?? null },
        counts: {
          strengthRecords: strength.length,
          cardioBouts: all.filter(isCardio).length,
          bodyEntries: body.length,
          proteinDays: all.filter((r) => r.key === 'protein').length,
        },
      };
    },
  },
  {
    name: 'get_workouts',
    title: 'Strength workouts',
    description: 'Strength sessions grouped by date, with every exercise and its sets (weight × reps, or bodyweight mode: bw / band / machine assist / added load). Dates are YYYY-MM-DD; default is the last 14 days.',
    inputSchema: {
      type: 'object',
      properties: { from: { type: 'string', description: 'YYYY-MM-DD, inclusive' }, to: { type: 'string', description: 'YYYY-MM-DD, inclusive' } },
      additionalProperties: false,
    },
    run(all, args) {
      const rg = range(args, 14);
      const days = {};
      all.filter((r) => isStrength(r) && rg.in(r.date)).forEach((r) => {
        const k = parseKey(r.key);
        const d = (days[r.date] ||= { date: r.date, sessions: {} });
        const s = (d.sessions[`${k.phase}/${k.session}`] ||= { phase: k.phase, session: k.session, exercises: [] });
        s.exercises.push(strengthEntry(r));
      });
      return { from: rg.from, to: rg.to, days: Object.values(days).sort((a, b) => (a.date < b.date ? -1 : 1)).map((d) => ({ date: d.date, sessions: Object.values(d.sessions) })) };
    },
  },
  {
    name: 'list_exercises',
    title: 'Exercises logged',
    description: 'Every exercise id that has strength records, with how many sessions and the last date. Use the id with get_exercise_history.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run(all) {
      const ex = {};
      all.filter(isStrength).forEach((r) => {
        const id = parseKey(r.key).exercise;
        const e = (ex[id] ||= { exercise: id, type: r.type || 'weight', sessions: 0, lastDate: '' });
        e.sessions++;
        if (r.date > e.lastDate) e.lastDate = r.date;
      });
      return { exercises: Object.values(ex).sort((a, b) => (a.lastDate < b.lastDate ? 1 : -1)) };
    },
  },
  {
    name: 'get_exercise_history',
    title: 'Exercise history',
    description: 'Session-by-session history of one exercise (sets and best estimated 1RM by Epley for weighted lifts), newest first. Use to judge progression or stalls.',
    inputSchema: {
      type: 'object',
      properties: { exercise: { type: 'string', description: 'Exercise id, e.g. "bench" (see list_exercises)' }, limit: { type: 'integer', minimum: 1, maximum: 100, default: 12 } },
      required: ['exercise'],
      additionalProperties: false,
    },
    run(all, args) {
      if (!args.exercise) throw new Error('exercise is required');
      const limit = Math.min(100, Math.max(1, +args.limit || 12));
      const rows = all.filter((r) => isStrength(r) && parseKey(r.key).exercise === args.exercise)
        .sort((a, b) => (a.date === b.date ? (b.ts ?? 0) - (a.ts ?? 0) : a.date < b.date ? 1 : -1))
        .slice(0, limit)
        .map((r) => ({ date: r.date, session: parseKey(r.key).session, ...strengthEntry(r), exercise: undefined }));
      return { exercise: args.exercise, sessions: rows };
    },
  },
  {
    name: 'get_body_metrics',
    title: 'Bodyweight and waist',
    description: 'Bodyweight and waist entries plus weekly averages (weeks start Monday; weight in kg). Waist going down with stable weight means the recomposition is working. Default: last 90 days.',
    inputSchema: {
      type: 'object',
      properties: { from: { type: 'string', description: 'YYYY-MM-DD' }, to: { type: 'string', description: 'YYYY-MM-DD' } },
      additionalProperties: false,
    },
    run(all, args) {
      const rg = range(args, 90);
      const body = all.filter((r) => r.key === 'body' && r.m && rg.in(r.date)).sort((a, b) => (a.date < b.date ? -1 : 1));
      const weeks = {};
      body.forEach((r) => {
        const d = new Date(r.date + 'T00:00:00Z');
        d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
        const w = (weeks[d.toISOString().slice(0, 10)] ||= { bw: [], waist: [] });
        if (r.m.bw != null) w.bw.push(toKg(+r.m.bw, r.bwUnit || 'kg'));
        if (r.m.waist != null) w.waist.push(+r.m.waist);
      });
      const avg = (a) => (a.length ? r1(a.reduce((x, y) => x + y, 0) / a.length) : null);
      return {
        from: rg.from, to: rg.to,
        entries: body.map((r) => ({ date: r.date, ...r.m, bwUnit: r.m.bw != null ? r.bwUnit || 'kg' : undefined })),
        weekly: Object.keys(weeks).sort().map((wk) => ({ week: wk, bwKg: avg(weeks[wk].bw), waistCm: avg(weeks[wk].waist) })),
      };
    },
  },
  {
    name: 'get_protein',
    title: 'Daily protein',
    description: 'Daily protein grams, the daily goal and how many logged days met it. On days with meals, protein is the sum of the meals; otherwise the manual daily total. Default: last 30 days.',
    inputSchema: {
      type: 'object',
      properties: { from: { type: 'string', description: 'YYYY-MM-DD' }, to: { type: 'string', description: 'YYYY-MM-DD' } },
      additionalProperties: false,
    },
    run(all, args) {
      const rg = range(args, 30);
      const goal = all.find((r) => r.id === '__protein__')?.goal ?? null;
      const byDay = proteinByDay(all);
      const days = Object.keys(byDay).filter(rg.in).sort().map((date) => ({ date, g: byDay[date] }));
      return { from: rg.from, to: rg.to, goalG: goal, days, daysLogged: days.length, daysMetGoal: goal ? days.filter((d) => d.g >= goal).length : null };
    },
  },
  {
    name: 'get_cardio',
    title: 'Cardio',
    description: 'Cardio bouts (treadmill, bike, burpees, HIIT, or cardio done inside a strength session) with minutes, distance, power, heart rate and estimated kcal, plus totals. Default: last 30 days.',
    inputSchema: {
      type: 'object',
      properties: { from: { type: 'string', description: 'YYYY-MM-DD' }, to: { type: 'string', description: 'YYYY-MM-DD' } },
      additionalProperties: false,
    },
    run(all, args) {
      const rg = range(args, 30);
      const bouts = all.filter((r) => isCardio(r) && rg.in(r.date)).sort((a, b) => (a.date === b.date ? (a.ts ?? 0) - (b.ts ?? 0) : a.date < b.date ? -1 : 1))
        .map((r) => ({
          date: r.date,
          modality: r.modality || r.fields?.modality || null,
          ...Object.fromEntries(Object.entries(r.fields || {}).filter(([k]) => k !== 'modality')),
          kcal: r.kcal != null ? Math.round(r.kcal) : null,
          kcalSource: r.kcalSrc || null,
          inSession: r.key !== 'cardio:log' || undefined,
        }));
      return {
        from: rg.from, to: rg.to, bouts,
        totals: { bouts: bouts.length, minutes: r1(bouts.reduce((a, b) => a + (+b.min || 0), 0)), kcal: Math.round(bouts.reduce((a, b) => a + (b.kcal || 0), 0)) },
      };
    },
  },
  {
    name: 'get_nutrition',
    title: 'Food log',
    description: 'Meals logged per day with kcal, protein, carbs and fat, and daily totals. Default: last 7 days. Use it to see what is already logged before adding a meal, and to find a meal id to remove.',
    inputSchema: {
      type: 'object',
      properties: { from: { type: 'string', description: 'YYYY-MM-DD' }, to: { type: 'string', description: 'YYYY-MM-DD' } },
      additionalProperties: false,
    },
    run(all, args) {
      const rg = range(args, 7);
      const days = {};
      all.filter((r) => isMeal(r) && rg.in(r.date)).sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0)).forEach((m) => (days[m.date] ||= []).push(m));
      return {
        from: rg.from, to: rg.to,
        proteinGoalG: all.find((r) => r.id === '__protein__')?.goal ?? null,
        days: Object.keys(days).sort().map((date) => ({ date, totals: sumMacros(days[date]), meals: days[date].map(mealOut) })),
      };
    },
  },
  {
    name: 'log_meal',
    title: 'Log a meal',
    write: true,
    description: 'Save one meal (or snack) to the food log with its kcal, protein, carbs and fat. Estimate the values from what the user ate (portion sizes, standard nutrition data) and put the per-food breakdown in items. Pass `date` as the user\'s LOCAL date. The day\'s protein in the app becomes the sum of its meals. Returns the meal id and the new day totals. Each call adds a new meal: to fix one, remove it with delete_meal and log it again.',
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'User\'s local date, YYYY-MM-DD' },
        name: { type: 'string', description: 'Short label, e.g. "Lunch: chicken rice bowl"' },
        ...MACRO_PROPS,
        items: {
          type: 'array', maxItems: 30, description: 'Optional breakdown per food',
          items: { type: 'object', properties: { name: { type: 'string' }, amount: { type: 'string', description: 'e.g. "150 g", "2 eggs"' }, ...MACRO_PROPS }, required: ['name'], additionalProperties: false },
        },
      },
      required: ['date', 'name', 'kcal', 'protein_g', 'carbs_g', 'fat_g'],
      additionalProperties: false,
    },
    run(all, args, store) {
      if (!DATE.test(args.date || '')) throw new Error('date must be YYYY-MM-DD (the user\'s local date)');
      const name = String(args.name || '').trim().slice(0, 120);
      if (!name) throw new Error('name is required');
      const items = Array.isArray(args.items) ? args.items.slice(0, 30).map((it) => ({
        name: String(it.name || '').slice(0, 80),
        ...(it.amount ? { amount: String(it.amount).slice(0, 40) } : {}),
        ...(it.kcal != null ? { kcal: num(it.kcal, 'items.kcal', 5000) } : {}),
        ...(it.protein_g != null ? { p: num(it.protein_g, 'items.protein_g', 500) } : {}),
        ...(it.carbs_g != null ? { c: num(it.carbs_g, 'items.carbs_g', 1000) } : {}),
        ...(it.fat_g != null ? { f: num(it.fat_g, 'items.fat_g', 500) } : {}),
      })) : undefined;
      const now = Date.now();
      const rec = {
        id: `meal:${crypto.randomUUID()}`, key: 'meal', kind: 'meal', date: args.date, ts: now, updatedAt: now,
        name, kcal: num(args.kcal, 'kcal', 10000), p: num(args.protein_g, 'protein_g', 500), c: num(args.carbs_g, 'carbs_g', 1000), f: num(args.fat_g, 'fat_g', 500),
        ...(items ? { items } : {}), src: 'claude',
      };
      store.upsertMany([rec]);
      const day = store.all().filter((r) => isMeal(r) && r.date === args.date);
      return { saved: mealOut(rec), date: args.date, dayTotals: sumMacros(day), meals: day.length };
    },
  },
  {
    name: 'delete_meal',
    title: 'Remove a meal',
    write: true,
    destructive: true,
    description: 'Remove one meal from the food log by its id (from get_nutrition or log_meal). Use only when the user asks to remove or correct a meal.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'Meal id, "meal:..."' } }, required: ['id'], additionalProperties: false },
    run(all, args, store) {
      const m = all.find((r) => r.id === args.id && r.key === 'meal');
      if (!m || m.deleted) throw new Error(`no meal with id ${args.id}`);
      const now = Date.now();
      store.upsertMany([{ ...m, deleted: true, ts: now, updatedAt: now }]);
      const day = store.all().filter((r) => isMeal(r) && r.date === m.date);
      return { removed: { id: m.id, name: m.name, date: m.date }, dayTotals: sumMacros(day) };
    },
  },
];
for (const t of TOOLS) {
  t.annotations = { title: t.title, readOnlyHint: !t.write, destructiveHint: !!t.destructive, idempotentHint: !t.write || !!t.destructive, openWorldHint: false };
}

/* ------------------------------------------------------------------ http */

function createMcp({ store, token, publicUrl, send, readJson, readForm }) {
  const tokenBuf = token ? Buffer.from(token) : null;
  const codes = new Map(); // code -> { clientId, redirectUri, challenge, exp }
  let failures = { n: 0, since: Date.now() };

  const base = (req) => publicUrl || `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers['x-forwarded-host'] || req.headers.host}`;
  const sameSecret = (s) => {
    if (!tokenBuf || typeof s !== 'string') return false;
    const b = Buffer.from(s);
    return b.length === tokenBuf.length && crypto.timingSafeEqual(b, tokenBuf);
  };
  const noStore = { 'Cache-Control': 'no-store' };

  function bearerOk(req) {
    const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
    if (!m) return false;
    return sameSecret(m[1]) || !!store.oauth.token(sha(m[1]), 'access');
  }

  function issue(clientId) {
    const access = rand(), refresh = rand();
    store.oauth.addToken(sha(access), 'access', clientId, Date.now() + ACCESS_TTL);
    store.oauth.addToken(sha(refresh), 'refresh', clientId, Date.now() + REFRESH_TTL);
    return { access_token: access, token_type: 'Bearer', expires_in: ACCESS_TTL / 1000, refresh_token: refresh, scope: 'workout' };
  }

  function consentPage(res, req, q, error) {
    const hidden = ['client_id', 'redirect_uri', 'state', 'code_challenge', 'code_challenge_method', 'resource', 'scope']
      .map((k) => `<input type="hidden" name="${k}" value="${esc(q[k])}">`).join('');
    const client = store.oauth.client(q.client_id);
    const html = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Conectar Recomp 4·D</title>
<style>body{font:16px system-ui;max-width:420px;margin:12vh auto;padding:0 20px;color:#111}input[type=password]{width:100%;padding:10px;font-size:16px;box-sizing:border-box}button{margin-top:12px;padding:10px 16px;font-size:16px}.err{color:#b00}</style>
<h1>Conectar Recomp 4·D</h1>
<p><b>${esc(client?.client_name || 'Una app')}</b> pide acceso a tu registro de entrenamiento: <b>leerlo</b> y <b>anotar comidas</b> (no puede cambiar series, peso ni cardio).</p>
${error ? `<p class="err">${esc(error)}</p>` : ''}
<form method="post" action="/oauth/authorize">${hidden}
<label>Tu SYNC_TOKEN<br><input type="password" name="password" autocomplete="current-password" required autofocus></label>
<button type="submit">Permitir</button></form></html>`;
    return send(req, res, error ? 401 : 200, html, { 'Content-Type': 'text/html; charset=utf-8', ...noStore, 'X-Frame-Options': 'DENY' });
  }

  function validAuthRequest(q) {
    const client = q.client_id && store.oauth.client(q.client_id);
    if (!client) return 'unknown client_id';
    if (!q.redirect_uri || !client.redirect_uris.includes(q.redirect_uri)) return 'redirect_uri not registered';
    return null;
  }

  async function rpc(msg) {
    const { id, method, params = {} } = msg || {};
    const ok = (result) => ({ jsonrpc: '2.0', id, result });
    const err = (code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
    if (!msg || msg.jsonrpc !== '2.0' || typeof method !== 'string') return err(-32600, 'invalid request');
    if (id === undefined) return null; // notification
    switch (method) {
      case 'initialize':
        return ok({
          protocolVersion: PROTOCOL_VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : PROTOCOL_VERSIONS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'recomp4d', title: 'Recomp 4·D workout log', version: '1.0.0' },
          instructions: 'Access to Jorge\'s Recomp 4·D training log (strength sets, bodyweight and waist, daily protein, cardio, food log). Everything is read-only except the food log: log_meal adds a meal (estimate kcal, protein, carbs and fat from what he ate) and delete_meal removes one. Call get_overview first; use the user\'s local date for meals. Weights carry their own unit (kg or lb). Dates are YYYY-MM-DD.',
        });
      case 'ping': return ok({});
      case 'tools/list':
        return ok({ tools: TOOLS.map(({ run, write, destructive, ...t }) => t) });
      case 'tools/call': {
        const tool = TOOLS.find((t) => t.name === params.name);
        if (!tool) return err(-32602, `unknown tool: ${params.name}`);
        try {
          const out = tool.run(store.all(), params.arguments || {}, store);
          return ok({ content: [{ type: 'text', text: JSON.stringify(out) }], isError: false });
        } catch (e) {
          return ok({ content: [{ type: 'text', text: e.message }], isError: true });
        }
      }
      default: return err(-32601, `method not found: ${method}`);
    }
  }

  /** Returns true if it handled the request. */
  async function handle(req, res, url) {
    const p = url.pathname;
    const b = base(req);

    if (p === '/.well-known/oauth-protected-resource' || p === '/.well-known/oauth-protected-resource/mcp') {
      return send(req, res, 200, { resource: `${b}/mcp`, authorization_servers: [b], scopes_supported: ['workout'], bearer_methods_supported: ['header'] }), true;
    }
    if (p === '/.well-known/oauth-authorization-server' || p === '/.well-known/openid-configuration') {
      return send(req, res, 200, {
        issuer: b,
        authorization_endpoint: `${b}/oauth/authorize`,
        token_endpoint: `${b}/oauth/token`,
        registration_endpoint: `${b}/oauth/register`,
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code', 'refresh_token'],
        code_challenge_methods_supported: ['S256'],
        token_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'],
        scopes_supported: ['workout'],
      }), true;
    }

    if (p === '/oauth/register' && req.method === 'POST') {
      if (!tokenBuf) return send(req, res, 503, { error: 'temporarily_unavailable' }), true;
      const body = await readJson(req);
      const uris = body?.redirect_uris;
      if (!Array.isArray(uris) || !uris.length || uris.length > 10 || !uris.every(okRedirect)) {
        return send(req, res, 400, { error: 'invalid_redirect_uri' }), true;
      }
      if (store.oauth.clientCount() >= MAX_CLIENTS) return send(req, res, 400, { error: 'invalid_client_metadata', error_description: 'too many clients' }), true;
      const method = ['client_secret_post', 'client_secret_basic'].includes(body.token_endpoint_auth_method) ? body.token_endpoint_auth_method : 'none';
      const client = {
        client_id: crypto.randomUUID(),
        client_id_issued_at: Math.floor(Date.now() / 1000),
        client_name: String(body.client_name || '').slice(0, 100) || undefined,
        redirect_uris: uris,
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: method,
      };
      const secret = method === 'none' ? null : rand();
      store.oauth.addClient(client.client_id, { ...client, secret_hash: secret && sha(secret) });
      return send(req, res, 201, { ...client, ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}) }, noStore), true;
    }

    if (p === '/oauth/authorize' && req.method === 'GET') {
      const q = Object.fromEntries(url.searchParams);
      const bad = !tokenBuf ? 'connector disabled: SYNC_TOKEN not set' : validAuthRequest(q);
      if (bad) return send(req, res, 400, bad, { 'Content-Type': 'text/plain; charset=utf-8' }), true;
      const back = new URL(q.redirect_uri);
      const fail = (e, d) => { back.searchParams.set('error', e); back.searchParams.set('error_description', d); if (q.state) back.searchParams.set('state', q.state); return send(req, res, 302, '', { Location: back.href }), true; };
      if (q.response_type !== 'code') return fail('unsupported_response_type', 'only code');
      if (!q.code_challenge || q.code_challenge_method !== 'S256') return fail('invalid_request', 'PKCE S256 required');
      return consentPage(res, req, q), true;
    }

    if (p === '/oauth/authorize' && req.method === 'POST') {
      const q = await readForm(req);
      const bad = !tokenBuf ? 'connector disabled' : validAuthRequest(q);
      if (bad || !q.code_challenge || q.code_challenge_method !== 'S256') return send(req, res, 400, bad || 'PKCE S256 required', { 'Content-Type': 'text/plain; charset=utf-8' }), true;
      // Slow down guessing: at most 10 wrong passwords per 15 minutes.
      if (Date.now() - failures.since > 15 * 60e3) failures = { n: 0, since: Date.now() };
      if (failures.n >= 10) return consentPage(res, req, q, 'Demasiados intentos. Espera 15 minutos.'), true;
      if (!sameSecret(q.password)) { failures.n++; return consentPage(res, req, q, 'Token incorrecto.'), true; }
      const code = rand();
      for (const [c, v] of codes) if (v.exp < Date.now()) codes.delete(c);
      codes.set(code, { clientId: q.client_id, redirectUri: q.redirect_uri, challenge: q.code_challenge, exp: Date.now() + CODE_TTL });
      const back = new URL(q.redirect_uri);
      back.searchParams.set('code', code);
      if (q.state) back.searchParams.set('state', q.state);
      back.searchParams.set('iss', b);
      return send(req, res, 302, '', { Location: back.href, ...noStore }), true;
    }

    if (p === '/oauth/token' && req.method === 'POST') {
      const f = await readForm(req);
      const tokErr = (status, error, d) => (send(req, res, status, { error, error_description: d }, noStore), true);
      // client authentication (basic header or post body), only for confidential clients
      let clientId = f.client_id, secret = f.client_secret;
      const basic = /^Basic (.+)$/.exec(req.headers.authorization || '');
      if (basic) { const [i, s] = Buffer.from(basic[1], 'base64').toString().split(':'); clientId = decodeURIComponent(i); secret = decodeURIComponent(s || ''); }
      const client = clientId && store.oauth.client(clientId);
      if (!client) return tokErr(401, 'invalid_client', 'unknown client');
      if (client.secret_hash && sha(secret || '') !== client.secret_hash) return tokErr(401, 'invalid_client', 'bad secret');

      if (f.grant_type === 'authorization_code') {
        const c = codes.get(f.code || '');
        codes.delete(f.code || '');
        if (!c || c.exp < Date.now() || c.clientId !== clientId || c.redirectUri !== f.redirect_uri) return tokErr(400, 'invalid_grant', 'bad code');
        const v = f.code_verifier || '';
        if (crypto.createHash('sha256').update(v).digest('base64url') !== c.challenge) return tokErr(400, 'invalid_grant', 'PKCE failed');
        return send(req, res, 200, issue(clientId), noStore), true;
      }
      if (f.grant_type === 'refresh_token') {
        const h = sha(f.refresh_token || '');
        const t = store.oauth.token(h, 'refresh');
        if (!t || t.clientId !== clientId) return tokErr(400, 'invalid_grant', 'bad refresh token');
        store.oauth.deleteToken(h); // rotate
        return send(req, res, 200, issue(clientId), noStore), true;
      }
      return tokErr(400, 'unsupported_grant_type', 'use authorization_code or refresh_token');
    }

    if (p === '/mcp') {
      if (!tokenBuf) return send(req, res, 503, { error: 'connector disabled: SYNC_TOKEN not set' }), true;
      if (!bearerOk(req)) {
        return send(req, res, 401, { error: 'unauthorized' }, {
          'WWW-Authenticate': `Bearer resource_metadata="${b}/.well-known/oauth-protected-resource/mcp", scope="workout"`,
        }), true;
      }
      if (req.method !== 'POST') return send(req, res, 405, { error: 'POST only (stateless, no SSE stream)' }, { Allow: 'POST' }), true;
      const body = await readJson(req);
      const batch = Array.isArray(body);
      const out = (await Promise.all((batch ? body : [body]).map(rpc))).filter(Boolean);
      if (!out.length) return send(req, res, 202, ''), true;
      return send(req, res, 200, batch ? out : out[0]), true;
    }
    return false;
  }

  return { handle };
}

module.exports = { createMcp, TOOLS };
