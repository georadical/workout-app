// App state (Svelte 5 runes). Settings live in the same `__*` records as the
// classic app, so both versions read and write the same data.
import { P, type WorkItem } from './catalog';
import { allRecords, saveLog, type Rec } from './db';
import { defaultCycle, makeAdded, todayStr } from './logic';

const SETTINGS_ID = '__settings__';

class AppState {
  phaseId = $state(Object.keys(P.phases)[0]);
  sessionId = $state('A');
  /** bottom navigation tab */
  tab = $state<'strength' | 'cardio' | 'habits' | 'progress'>('strength');
  cycle = $state(defaultCycle());
  swaps = $state<Record<string, string>>({});
  adds = $state<Record<string, WorkItem[]>>({});
  units = $state<Record<string, string>>({});
  bwUnit = $state('kg');
  timers = $state<Record<string, Record<string, number>>>({});
  circuits = $state<Record<string, { exercises: string[]; defaults: any }>>({});
  /** bumped after every save so views that read IndexedDB refresh */
  version = $state(0);
  ready = $state(false);

  get dayScope() { return `${todayStr()}:${this.phaseId}:${this.sessionId}`; }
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
  get circuitCardioKey() { return `cardio:circuit:${this.cycle}:${this.phaseId}:${this.sessionId}`; }
  exUnit(id: string) { return this.units[id] || 'kg'; }

  async load() {
    const all = await allRecords();
    const by = (id: string) => all.find((r) => r.id === id);
    const s = by(SETTINGS_ID); if (s?.cycle) this.cycle = s.cycle;
    const sw = by('__swaps__');
    if (sw?.map) { const m: Record<string, string> = {}; Object.keys(sw.map).forEach((k) => { if (/^\d{4}-\d{2}-\d{2}:/.test(k)) m[k] = sw.map[k]; }); this.swaps = m; }
    const a = by('__adds__'); if (a?.map) this.adds = a.map;
    const u = by('__units__'); if (u?.map) this.units = u.map;
    const b = by('__bwunit__'); if (b?.u) this.bwUnit = b.u;
    const t = by('__timers__'); if (t?.map) this.timers = t.map;
    const c = by('__circuits__'); if (c?.map) this.circuits = c.map;
  }

  async save(rec: Rec) { await saveLog($state.snapshot(rec) as Rec); this.version++; }

  setCycle(v: string) { this.cycle = v; return this.save({ id: SETTINGS_ID, key: SETTINGS_ID, cycle: v, ts: Date.now() }); }
  setUnit(id: string, u: string) { this.units[id] = u; return this.save({ id: '__units__', key: '__units__', map: this.units, ts: Date.now() }); }
  setBwUnit(u: string) { this.bwUnit = u; return this.save({ id: '__bwunit__', key: '__bwunit__', u, ts: Date.now() }); }
  saveTimers() { return this.save({ id: '__timers__', key: '__timers__', map: this.timers, ts: Date.now() }); }
  saveCircuits() { return this.save({ id: '__circuits__', key: '__circuits__', map: this.circuits, ts: Date.now() }); }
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
