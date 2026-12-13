// Recomp 4·D server: serves the app (like the old Caddy setup) and a small
// sync API backed by SQLite. Single user, authenticated with SYNC_TOKEN.
//
// Env:
//   PORT        default 8080
//   SYNC_TOKEN  secret for /api/* (API is disabled with 503 if unset)
//   PUBLIC_URL  optional, e.g. https://….up.railway.app (OAuth issuer for /mcp;
//               otherwise taken from the request's Host / X-Forwarded-*)
//   DATA_DIR    where recomp.db lives; defaults to the Railway volume
//               (RAILWAY_VOLUME_MOUNT_PATH) or ./data
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { openStore } = require('./store');
const { createMcp } = require('./mcp');

// Built app (npm run build → dist/). Only files inside it are served:
// never the server code, the database or the rest of the repo.
const PUBLIC_DIR = process.env.PUBLIC_DIR || path.resolve(__dirname, '..', 'dist');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};
// HTML, SW and manifest must always be revalidated so updates reach the phone.
const FRESH = /\.(html|webmanifest)$|^\/sw\.js$/;
const MAX_BODY = 20 * 1024 * 1024;

function createServer({ dataDir, token, publicUrl, log = console } = {}) {
  const store = openStore(path.join(dataDir, 'recomp.db'));
  const tokenBuf = token ? Buffer.from(token) : null;

  function authorized(req) {
    const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
    if (!m || !tokenBuf) return false;
    const got = Buffer.from(m[1]);
    return got.length === tokenBuf.length && crypto.timingSafeEqual(got, tokenBuf);
  }

  function send(req, res, status, body, extra = {}) {
    const headers = { ...extra }; // never mutate the caller's object (shared header constants)
    let buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    if (!headers['Content-Type']) headers['Content-Type'] = 'application/json; charset=utf-8';
    if (buf.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && !/image/.test(headers['Content-Type'])) {
      buf = zlib.gzipSync(buf);
      headers['Content-Encoding'] = 'gzip';
      headers['Vary'] = 'Accept-Encoding';
    }
    headers['Content-Length'] = buf.length;
    res.writeHead(status, headers);
    res.end(req.method === 'HEAD' ? undefined : buf);
  }

  function readJson(req) {
    return new Promise((resolve, reject) => {
      let size = 0; const chunks = [];
      req.on('data', c => {
        size += c.length;
        if (size > MAX_BODY) { reject(Object.assign(new Error('body too large'), { status: 413 })); req.destroy(); return; }
        chunks.push(c);
      });
      req.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null')); }
        catch { reject(Object.assign(new Error('invalid JSON'), { status: 400 })); }
      });
      req.on('error', reject);
    });
  }

  async function readForm(req) {
    const chunks = []; let size = 0;
    for await (const c of req) { size += c.length; if (size > 64 * 1024) throw Object.assign(new Error('body too large'), { status: 413 }); chunks.push(c); }
    const text = Buffer.concat(chunks).toString('utf8');
    if (/json/.test(req.headers['content-type'] || '')) { try { return JSON.parse(text) || {}; } catch { return {}; } }
    return Object.fromEntries(new URLSearchParams(text));
  }

  // MCP connector for Claude (/mcp + OAuth). See server/mcp.js.
  const mcp = createMcp({ store, token, publicUrl, send, readJson, readForm });

  async function api(req, res, url) {
    const p = url.pathname;
    if (p === '/api/health') return send(req, res, 200, { ok: true, sync: !!tokenBuf });
    if (!tokenBuf) return send(req, res, 503, { error: 'sync disabled: SYNC_TOKEN not set' });
    if (!authorized(req)) return send(req, res, 401, { error: 'unauthorized' });

    if (p === '/api/changes' && req.method === 'GET') {
      const since = Math.max(0, parseInt(url.searchParams.get('since') || '0', 10) || 0);
      return send(req, res, 200, store.changesSince(since));
    }
    if (p === '/api/changes' && req.method === 'POST') {
      const body = await readJson(req);
      if (!body || !Array.isArray(body.records)) return send(req, res, 400, { error: 'expected {records:[...]}' });
      return send(req, res, 200, store.upsertMany(body.records));
    }
    if (p === '/api/import' && req.method === 'POST') {
      const body = await readJson(req);
      if (!body || body.app !== 'recomp4d' || !Array.isArray(body.logs)) return send(req, res, 400, { error: 'not a Recomp 4·D backup' });
      const r = store.upsertMany(body.logs);
      log.info?.(`import: ${r.applied} applied, ${r.skipped} skipped, ${r.invalid} invalid`);
      return send(req, res, 200, r);
    }
    if (p === '/api/export' && req.method === 'GET') {
      const payload = { app: 'recomp4d', schema: 1, exportedAt: new Date().toISOString(), cycle: store.cycle(), logs: store.all() };
      return send(req, res, 200, JSON.stringify(payload, null, 2), {
        'Content-Disposition': `attachment; filename="recomp-backup-server-${new Date().toISOString().slice(0, 10)}.json"`,
        'Content-Type': 'application/json; charset=utf-8',
      });
    }
    if (p === '/api/stats' && req.method === 'GET') return send(req, res, 200, store.stats());
    return send(req, res, 404, { error: 'not found' });
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      if (await mcp.handle(req, res, url)) return;
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(req, res, 405, 'method not allowed', { 'Content-Type': 'text/plain' });
      // The old single-file app was removed in phase 5; send old bookmarks to the current app.
      if (url.pathname === '/classic.html') return send(req, res, 301, '', { Location: '/workout.html' });
      const p = url.pathname === '/' ? '/index.html' : url.pathname;
      const file = path.join(PUBLIC_DIR, path.normalize(p));
      const type = TYPES[path.extname(file)];
      if (!type || !file.startsWith(PUBLIC_DIR + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        return send(req, res, 404, 'not found', { 'Content-Type': 'text/plain' });
      }
      const body = fs.readFileSync(file);
      const headers = { 'Content-Type': type };
      if (FRESH.test(p)) headers['Cache-Control'] = 'no-cache';
      else if (p.startsWith('/assets/')) headers['Cache-Control'] = 'public, max-age=31536000, immutable';
      return send(req, res, 200, body, headers);
    } catch (e) {
      if (e.status) return send(req, res, e.status, { error: e.message });
      log.error?.(e);
      return send(req, res, 500, { error: 'internal error' });
    }
  });
  server.on('close', () => store.close());
  return server;
}

module.exports = { createServer };

if (require.main === module) {
  const onRailway = !!process.env.RAILWAY_ENVIRONMENT_NAME || !!process.env.RAILWAY_PROJECT_ID;
  const dataDir = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(PUBLIC_DIR, 'data');
  if (onRailway && !process.env.RAILWAY_VOLUME_MOUNT_PATH && !process.env.DATA_DIR) {
    console.warn('WARNING: no Railway volume attached. The database will be LOST on every deploy. Add a volume mounted at /data.');
  }
  if (!process.env.SYNC_TOKEN) console.warn('SYNC_TOKEN not set: serving the app only, /api is disabled.');
  fs.mkdirSync(dataDir, { recursive: true });
  const port = +process.env.PORT || 8080;
  createServer({ dataDir, token: process.env.SYNC_TOKEN, publicUrl: process.env.PUBLIC_URL }).listen(port, () => console.log(`Recomp 4·D on :${port}, data in ${dataDir}`));
}
