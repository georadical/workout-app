// App state (Svelte 5 runes). Settings live in the same `__*` records as the
// classic app, so both versions read and write the same data.
import { P, type WorkItem } from './catalog';
import { allRecords, saveLog, type Rec } from './db';
import { sync } from './sync.svelte';
import { defaultCycle, makeAdded, todayStr } from './logic';

const SETTINGS_ID = '__settings__';

class AppState {
  phaseId = $state(Object.keys(P.phases)[0]);
  /** '' until the user picks a session for the chosen date */
  sessionId = $state('');
  /** training date being viewed/logged (YYYY-MM-DD), defaults to today */
  date = $state(todayStr());
  /** bottom navigation tab */
  tab = $state<'strength' | 'cardio' | 'habits' | 'progress'>('strength');
  cycle = $state(defaultCycle());
  swaps = $state<Record<string, string>>({});
  adds = $state<Record<string, WorkItem[]>>({});
  units = $state<Record<string, string>>({});
  bwUnit = $state('kg');
  timers = $state<Record<string, Record<string, number>>>({});
  /** bumped after every save so views that read IndexedDB refresh */
  version = $state(0);
  ready = $state(false);

  get dayScope() { return `${this.date}:${this.phaseId}:${this.sessionId}`; }
  get baseWork(): WorkItem[] { return P.phases[this.phaseId]?.sessions?.[this.sessionId]?.work || []; }
  get todayAdds(): WorkItem[] { return this.adds[this.dayScope] || []; }

  effEx(i: number, it: WorkItem) { return this.swaps[`${this.dayScope}:${i}`] || it.exerciseId; }
  effectiveIds(exceptSlot = -1) {
    const ids = new Set<string>();
    this.baseWork.forEach((it, i) => { if (i !== exceptSlot) ids.add(this.effEx(i, it)); });
    this.todayAdds.forEach((a) => ids.add(a.exerciseId));
    return ids;
  }
  recKey(it: WorkItem) {
    const b = `${this.cycle}:${this.phaseId}:${this.sessionId}:${it.exerciseId}`;
    return it.added ? 'add:' + b : b;
  }
  exUnit(id: string) { return this.units[id] || 'kg'; }

  /** Read settings from IndexedDB. `pick` also opens the session logged on the current date. */
  async load(pick = true) {
    const all = await allRecords();
    const by = (id: string) => all.find((r) => r.id === id);
    const s = by(SETTINGS_ID); if (s?.cycle) this.cycle = s.cycle;
    const sw = by('__swaps__');
    if (sw?.map) { const m: Record<string, string> = {}; Object.keys(sw.map).forEach((k) => { if (/^\d{4}-\d{2}-\d{2}:/.test(k)) m[k] = sw.map[k]; }); this.swaps = m; }
    const a = by('__adds__'); if (a?.map) this.adds = a.map;
    const u = by('__units__'); if (u?.map) this.units = u.map;
    const b = by('__bwunit__'); if (b?.u) this.bwUnit = b.u;
    const t = by('__timers__'); if (t?.map) this.timers = t.map;
    if (pick || !this.sessionId) this.pickSessionFor(all);
  }

  /** Choose a date: if strength sets were logged that day, open that session, else none. */
  async setDate(d: string) {
    this.date = d;
    this.pickSessionFor(await allRecords());
  }
  private pickSessionFor(all: Rec[]) {
    const r = all
      .filter((x) => x.date === this.date && (x.type === 'weight' || x.type === 'bw' || x.type === 'amrap' || x.type === 'time') && x.sets?.length)
      .sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0))[0];
    if (!r) { this.sessionId = ''; return; }
    const [, phase, session] = String(r.key).replace(/^add:/, '').split(':');
    if (P.phases[phase]?.sessions?.[session]) { this.phaseId = phase; this.sessionId = session; }
    else this.sessionId = '';
  }

  /** Every local write: stamped so the newest copy wins, then queued for sync. */
  async save(rec: Rec) {
    const snap = $state.snapshot(rec) as Rec;
    const now = Date.now();
    // keep a stamp the caller just set (so ts === updatedAt); an old one copied from a stored record is replaced
    const r = { ...snap, updatedAt: snap.updatedAt && now - snap.updatedAt < 5000 ? snap.updatedAt : now };
    await saveLog(r);
    this.version++;
    sync.markDirty(r.id);
  }

  setCycle(v: string) { this.cycle = v; return this.save({ id: SETTINGS_ID, key: SETTINGS_ID, cycle: v, ts: Date.now() }); }
  setUnit(id: string, u: string) { this.units[id] = u; return this.save({ id: '__units__', key: '__units__', map: this.units, ts: Date.now() }); }
  setBwUnit(u: string) { this.bwUnit = u; return this.save({ id: '__bwunit__', key: '__bwunit__', u, ts: Date.now() }); }
  saveTimers() { return this.save({ id: '__timers__', key: '__timers__', map: this.timers, ts: Date.now() }); }
  private saveAdds() { return this.save({ id: '__adds__', key: '__adds__', map: this.adds, ts: Date.now() }); }
  addExercise(exId: string) {
    const k = this.dayScope;
    this.adds[k] = [...(this.adds[k] || []), makeAdded(exId, this.phaseId)];
    return this.saveAdds();
  }
  removeAdd(idx: number) {
    const k = this.dayScope;
    const arr = [...(this.adds[k] || [])]; arr.splice(idx, 1);
    if (arr.length) this.adds[k] = arr; else delete this.adds[k];
    return this.saveAdds();
  }
}

export const app = new AppState();
