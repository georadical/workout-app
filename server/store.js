// SQLite store: one row per app record, same shape as the IndexedDB `logs` store.
// Conflict rule: last write wins per id, by the record's own updatedAt (or ts).
// `seq` is a server-assigned cursor so clients can ask "what changed since N".
'use strict';
const { DatabaseSync } = require('node:sqlite');

function stamp(rec) {
  const t = Number(rec.updatedAt ?? rec.ts);
  return Number.isFinite(t) ? t : 0;
}

function openStore(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    CREATE TABLE IF NOT EXISTS records (
      id         TEXT PRIMARY KEY,
      key        TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      seq        INTEGER NOT NULL,
      data       TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS records_seq ON records(seq);
    CREATE INDEX IF NOT EXISTS records_key ON records(key);
    CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
    -- OAuth for the MCP connector (server/mcp.js). Tokens are stored hashed.
    CREATE TABLE IF NOT EXISTS oauth_clients (id TEXT PRIMARY KEY, data TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS oauth_tokens (
      hash       TEXT PRIMARY KEY,
      kind       TEXT NOT NULL,           -- 'access' | 'refresh'
      client_id  TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    );
  `);
  const getStamp = db.prepare('SELECT updated_at FROM records WHERE id = ?');
  const nextSeq = db.prepare(`INSERT INTO meta (k, v) VALUES ('seq', '1')
    ON CONFLICT(k) DO UPDATE SET v = CAST(v AS INTEGER) + 1 RETURNING CAST(v AS INTEGER) AS seq`);
  const upsert = db.prepare(`INSERT INTO records (id, key, updated_at, seq, data) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET key = excluded.key, updated_at = excluded.updated_at, seq = excluded.seq, data = excluded.data`);
  const since = db.prepare('SELECT seq, data FROM records WHERE seq > ? ORDER BY seq LIMIT 5000');
  const curSeq = db.prepare("SELECT CAST(v AS INTEGER) AS seq FROM meta WHERE k = 'seq'");

  function cursor() { const r = curSeq.get(); return r ? r.seq : 0; }

  function upsertMany(records) {
    let applied = 0, skipped = 0, invalid = 0;
    db.exec('BEGIN');
    try {
      for (const rec of records) {
        if (!rec || typeof rec !== 'object' || typeof rec.id !== 'string' || !rec.id || rec.key == null) { invalid++; continue; }
        const t = stamp(rec);
        const cur = getStamp.get(rec.id);
        if (cur && cur.updated_at > t) { skipped++; continue; } // server copy is newer
        upsert.run(rec.id, String(rec.key), t, nextSeq.get().seq, JSON.stringify(rec));
        applied++;
      }
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    return { applied, skipped, invalid, cursor: cursor() };
  }

  function changesSince(n) {
    const rows = since.all(n);
    return { records: rows.map(r => JSON.parse(r.data)), cursor: rows.length ? rows[rows.length - 1].seq : Math.max(n, 0), more: rows.length === 5000 };
  }

  function all() { return db.prepare('SELECT data FROM records ORDER BY id').all().map(r => JSON.parse(r.data)); }
  function cycle() { const r = db.prepare("SELECT data FROM records WHERE id = '__settings__'").get(); return r ? JSON.parse(r.data).cycle : undefined; }
  function stats() {
    const total = db.prepare('SELECT COUNT(*) AS n FROM records').get().n;
    const last = db.prepare('SELECT MAX(updated_at) AS t FROM records').get().t;
    return { records: total, lastUpdate: last ? new Date(last).toISOString() : null, cursor: cursor() };
  }

  const oauth = {
    addClient(id, data) { db.prepare('INSERT INTO oauth_clients (id, data, created_at) VALUES (?, ?, ?)').run(id, JSON.stringify(data), Date.now()); },
    client(id) { const r = db.prepare('SELECT data FROM oauth_clients WHERE id = ?').get(id); return r ? JSON.parse(r.data) : null; },
    clientCount() { return db.prepare('SELECT COUNT(*) AS n FROM oauth_clients').get().n; },
    addToken(hash, kind, clientId, expiresAt) {
      db.prepare('DELETE FROM oauth_tokens WHERE expires_at < ?').run(Date.now());
      db.prepare('INSERT INTO oauth_tokens (hash, kind, client_id, expires_at) VALUES (?, ?, ?, ?)').run(hash, kind, clientId, expiresAt);
    },
    token(hash, kind) {
      const r = db.prepare('SELECT client_id, expires_at FROM oauth_tokens WHERE hash = ? AND kind = ?').get(hash, kind);
      return r && r.expires_at > Date.now() ? { clientId: r.client_id } : null;
    },
    deleteToken(hash) { db.prepare('DELETE FROM oauth_tokens WHERE hash = ?').run(hash); },
  };

  return { upsertMany, changesSince, all, cycle, stats, oauth, close: () => db.close() };
}

module.exports = { openStore };
