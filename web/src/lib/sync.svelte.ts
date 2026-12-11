// Automatic sync with the server (/api/changes). Offline-first:
// IndexedDB stays the source the UI reads; every local save is queued and
// pushed when there is a connection, and changes from other devices are pulled.
// Conflict rule (same as the server): last write wins per record id, by
// `updatedAt` (or `ts`).
import { allRecords, saveLog, type Rec } from './db';

const LS_TOKEN = 'recompSyncToken';
const LS_CURSOR = 'recompSyncCursor';
const LS_OUTBOX = 'recompSyncOutbox';
const LS_LAST = 'recompSyncLast';

export const stamp = (r: Rec | undefined) => {
  const t = Number(r?.updatedAt ?? r?.ts);
  return Number.isFinite(t) ? t : 0;
};

type Status = 'off' | 'idle' | 'syncing' | 'ok' | 'offline' | 'unauthorized' | 'error';

const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

class Sync {
  status = $state<Status>('off');
  pending = $state(0);
  lastSync = $state<number | null>(null);
  hasToken = $state(false);
  /** called after remote changes were written locally, so the UI reloads */
  onRemoteChanges: () => Promise<void> | void = () => {};

  private outbox = new Set<string>();
  private running: Promise<void> | null = null;
  private again = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    try { (JSON.parse(ls.get(LS_OUTBOX) || '[]') as string[]).forEach((id) => this.outbox.add(id)); } catch { /* ignore */ }
    this.pending = this.outbox.size;
    this.hasToken = !!ls.get(LS_TOKEN);
    const last = Number(ls.get(LS_LAST)); this.lastSync = last || null;
    this.status = this.hasToken ? 'idle' : 'off';
  }

  private get token() { return ls.get(LS_TOKEN) || ''; }
  private get cursor() { return Number(ls.get(LS_CURSOR)) || 0; }
  private saveOutbox() { ls.set(LS_OUTBOX, JSON.stringify([...this.outbox])); this.pending = this.outbox.size; }

  /** Start listening for connectivity/foreground events and do a first sync. */
  start() {
    if (typeof window === 'undefined') return;
    window.addEventListener('online', () => this.now());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.now(); });
    setInterval(() => { if (document.visibilityState === 'visible') this.now(); }, 60_000);
    this.now();
  }

  /** Record a local change to push. */
  markDirty(id: string) {
    this.outbox.add(id); this.saveOutbox();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.now(), 800);
  }

  /** Save the token. The first time, every local record is queued for upload. */
  async setToken(token: string) {
    token = token.trim();
    if (!token) { ls.del(LS_TOKEN); this.hasToken = false; this.status = 'off'; return; }
    const first = !ls.get(LS_TOKEN) && !this.cursor;
    ls.set(LS_TOKEN, token); this.hasToken = true;
    if (first) { (await allRecords()).forEach((r) => r.id && this.outbox.add(r.id)); this.saveOutbox(); }
    await this.now();
  }

  /** Run a sync now (coalesces concurrent calls). */
  now(): Promise<void> {
    if (!this.token) { this.status = 'off'; return Promise.resolve(); }
    if (this.running) { this.again = true; return this.running; }
    this.running = this.run().finally(() => {
      this.running = null;
      if (this.again) { this.again = false; this.now(); }
    });
    return this.running;
  }

  private async api(path: string, init: RequestInit = {}) {
    const res = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.token}` } });
    if (res.status === 401) throw Object.assign(new Error('unauthorized'), { kind: 'unauthorized' });
    if (!res.ok) throw Object.assign(new Error('HTTP ' + res.status), { kind: 'error' });
    return res.json();
  }

  private async run() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { this.status = 'offline'; return; }
    this.status = 'syncing';
    try {
      await this.push();
      const changed = await this.pull();
      this.lastSync = Date.now(); ls.set(LS_LAST, String(this.lastSync));
      this.status = 'ok';
      if (changed) await this.onRemoteChanges();
    } catch (e: any) {
      this.status = e?.kind === 'unauthorized' ? 'unauthorized' : e?.kind === 'error' ? 'error' : 'offline';
    }
  }

  private async push() {
    if (!this.outbox.size) return;
    const ids = [...this.outbox];
    const all = await allRecords();
    const byId = new Map(all.map((r) => [r.id, r]));
    const records = ids.map((id) => byId.get(id)).filter(Boolean) as Rec[];
    for (let i = 0; i < records.length; i += 500) {
      await this.api('/api/changes', { method: 'POST', body: JSON.stringify({ records: records.slice(i, i + 500) }) });
    }
    ids.forEach((id) => this.outbox.delete(id)); // ids marked during the push stay queued
    this.saveOutbox();
  }

  private async pull(): Promise<boolean> {
    let changed = false;
    let cursor = this.cursor;
    for (;;) {
      const res = await this.api(`/api/changes?since=${cursor}`);
      if (res.records.length) {
        const local = new Map((await allRecords()).map((r) => [r.id, r]));
        for (const rec of res.records as Rec[]) {
          if (!rec?.id) continue;
          const mine = local.get(rec.id);
          if (mine && stamp(mine) >= stamp(rec)) continue; // ours is newer or the same
          if (this.outbox.has(rec.id) && mine) continue;    // local edit waiting to go up
          await saveLog(rec);
          changed = true;
        }
      }
      cursor = res.cursor; ls.set(LS_CURSOR, String(cursor));
      if (!res.more) break;
    }
    return changed;
  }
}

export const sync = new Sync();
