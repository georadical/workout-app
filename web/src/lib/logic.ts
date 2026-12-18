// Pure helpers ported from the classic app.
import { P, EQUIV, equipOf, exTypeCI, type WorkItem } from './catalog';
import type { Rec } from './db';

export function localDS(x: Date) {
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
}
export const todayStr = () => localDS(new Date());
export function defaultCycle() { const d = new Date(); return d.getFullYear() + '-Q' + (Math.floor(d.getMonth() / 3) + 1); }

export type ExType = 'weight' | 'amrap' | 'time' | 'bw';
/** Bodyweight exercises that can be done at bodyweight, assisted or weighted. */
export const BW_LOAD = new Set(['pullup', 'chinup', 'dip', 'pushup', 'pike-pushup', 'inverted-row', 'hanging-knee-raise', 'hanging-leg-raise', 'assisted-pullup']);
export function exType(it: WorkItem): ExType {
  if (it.reps && it.reps !== 'AMRAP' && !it.repRange) return 'time';
  if (BW_LOAD.has(it.exerciseId)) return 'bw';
  if (it.reps === 'AMRAP') return 'amrap';
  return 'weight';
}

/* ---------- bodyweight sets ----------
 * A `bw` record stores per set { m, r, w? }:
 *   m = 'bw' (bodyweight) | 'band' (band assist, load unknown) | 'machine' (w = assist) | 'add' (w = added load)
 *   w is in the record's `unit`. Effective load = bodyweight − assist | bodyweight + added. */
export type BwMode = 'bw' | 'band' | 'machine' | 'add';
export const BW_MODES: { m: BwMode; label: string; short: string }[] = [
  { m: 'bw', label: 'Bodyweight', short: 'BW' },
  { m: 'band', label: 'Band', short: 'Band' },
  { m: 'machine', label: 'Machine', short: 'Assist' },
  { m: 'add', label: 'Weighted', short: '+Load' },
];
export const modeHasLoad = (m: string) => m === 'machine' || m === 'add';
export function fmtBwSet(st: any, unit: string) {
  const r = st.r ?? 0;
  if (st.m === 'add') return `+${st.w || 0}${unit}×${r}`;
  if (st.m === 'machine') return `−${st.w || 0}${unit}×${r}`;
  if (st.m === 'band') return `band×${r}`;
  return `BW×${r}`;
}
/** What the weight field means for this exercise (consistent logging). */
export function weightHint(exId: string, m?: string): string {
  if (m === 'add') return 'Added load only';
  if (m === 'machine') return 'Assist on the machine';
  const name = (P.exercises[exId]?.name || exId).toLowerCase();
  if (/one-arm|single-(arm|leg)|unilateral/.test(name)) return 'Weight per side';
  const eq = equipOf(exId);
  if (eq === 'barbell') return 'Total, bar included';
  if (eq === 'dumbbell') return 'One dumbbell';
  if (eq === 'kettlebell') return 'One kettlebell';
  if (eq === 'machine') return 'Stack number';
  return 'Added load only';
}
/** Bodyweight (kg) on a date: latest body record on or before it, else the earliest after it. */
export function bwKgOn(all: Rec[], date: string): number | null {
  const b = all.filter((r) => r.key === 'body' && r.m?.bw != null).sort((a, c) => (a.date! < c.date! ? -1 : a.date! > c.date! ? 1 : (a.ts ?? 0) - (c.ts ?? 0)));
  if (!b.length) return null;
  const before = b.filter((r) => r.date! <= date);
  const r = before.length ? before[before.length - 1] : b[0];
  return convW(r.m.bw, r.bwUnit || 'kg', 'kg');
}
/** Prescription text, split into main + secondary part like the classic `rxText`. */
export function rxParts(it: WorkItem): { main: string; rest: string } {
  const t = exType(it);
  const rir = it.rir != null ? ` @ RIR ${it.rir}` : '';
  const rest = it.restLabel || it.restSec + 's';
  if (it.reps === 'AMRAP') return { main: `${it.sets} × AMRAP${rir}`, rest: ` · rest ${rest}` };
  if (t === 'time') return { main: `${it.sets} × ${it.reps}`, rest: ` · rest ${rest}` };
  const rr = it.repRange!;
  const r = rr[0] === rr[1] ? rr[0] : rr[0] + '–' + rr[1];
  return { main: `${it.sets} × ${r}${rir}`, rest: ` · rest ${rest}` };
}

export function defaultRx(type: string, phaseCode: string) {
  const T: Record<string, Record<string, { sets: number; repRange: [number, number]; rir: string; restSec: number }>> = {
    M1: { compound: { sets: 3, repRange: [8, 12], rir: '2-3', restSec: 120 }, isolation: { sets: 3, repRange: [12, 15], rir: '1-2', restSec: 75 } },
    M2: { compound: { sets: 4, repRange: [6, 10], rir: '1-2', restSec: 150 }, isolation: { sets: 3, repRange: [10, 12], rir: '1-2', restSec: 90 } },
    M3: { compound: { sets: 4, repRange: [3, 6], rir: '0-1', restSec: 180 }, isolation: { sets: 3, repRange: [8, 10], rir: '1', restSec: 90 } },
  };
  const ph = T[phaseCode] || T.M1;
  return { ...(ph[type] || ph.isolation) };
}
const TIME_EX = new Set(['plank', 'side-plank', 'hollow-hold', 'dead-bug']);
const BW_AMRAP = new Set(['pushup', 'pike-pushup', 'chinup', 'pullup', 'dip', 'inverted-row', 'hanging-leg-raise', 'hanging-knee-raise', 'assisted-pullup']);
export function makeAdded(exId: string, phaseId: string): WorkItem {
  if (TIME_EX.has(exId)) return { exerciseId: exId, added: true, sets: 3, reps: '30–45s hold', repRange: null, rir: null, restSec: 60 };
  if (BW_AMRAP.has(exId)) return { exerciseId: exId, added: true, sets: 3, reps: 'AMRAP', repRange: null, rir: null, restSec: 90 };
  const rx = defaultRx(exTypeCI(exId), phaseId);
  return { exerciseId: exId, added: true, sets: rx.sets, repRange: rx.repRange, rir: rx.rir, restSec: rx.restSec, reps: null };
}
export const equivalentsOf = (id: string) => EQUIV.equivalents[id] || [];

/* ---------- adherence ---------- */
export type DayPct = Record<string, { pct: number; detail: string }>;
export function computeDayPct(all: Rec[]): DayPct {
  const recs = all.filter((r) => r.id && !String(r.id).startsWith('__') && !String(r.key).startsWith('cardio:') && !String(r.key).startsWith('add:') && !(Array.isArray(r.sets) && !r.sets.length));
  const byDay: Record<string, Record<string, Set<string>>> = {};
  recs.forEach((r) => {
    const parts = String(r.key).split(':');
    const phase = parts[1], session = parts[2], ex = parts.slice(3).join(':');
    if (!phase || !session || !r.date) return;
    const d = (byDay[r.date] = byDay[r.date] || {});
    (d[phase + '|' + session] = d[phase + '|' + session] || new Set()).add(ex);
  });
  const out: DayPct = {};
  Object.keys(byDay).forEach((d) => {
    let best = 0, detail = '';
    Object.keys(byDay[d]).forEach((k) => {
      const [phase, session] = k.split('|');
      const presc = (P.phases[phase]?.sessions?.[session]?.work || []).length;
      const done = byDay[d][k].size;
      const pct = presc ? Math.min(1, done / presc) : 0;
      if (pct >= best) { best = pct; detail = `${session} · ${done}/${presc} exercises`; }
    });
    out[d] = { pct: best, detail };
  });
  return out;
}
export type CardioDay = Record<string, { min: number; kcal: number }>;
export function computeCardioDay(all: Rec[]): CardioDay {
  const day: CardioDay = {};
  all.filter((r) => String(r.key).startsWith('cardio:')).forEach((r) => {
    const min = (r.fields || {}).min || 0;
    const cur = (day[r.date!] = day[r.date!] || { min: 0, kcal: 0 });
    cur.min += min;
    cur.kcal += r.kcal || 0;
  });
  return day;
}

/* ---------- dashboard ---------- */
export const e1rm = (w: number, r: number | null) => w * (1 + (r || 0) / 30); // Epley
const LB_PER_KG = 2.20462;
export const convW = (v: number, from: string, to: string) => (from === to ? v : to === 'lb' ? v * LB_PER_KG : v / LB_PER_KG);

export type LiftPoint = { date: string; e1rm: number; vol: number; unit: string; ts: number; reps: number };
const isLiftRec = (r: Rec) => (r.type === 'weight' || r.type === 'bw') && !String(r.key).startsWith('cardio:') && !!r.sets?.length;
export function strengthByExercise(all: Rec[], exId: string): LiftPoint[] {
  const recs = all.filter((r) => isLiftRec(r) && String(r.key).split(':').slice(-1)[0] === exId);
  const byDate: Record<string, LiftPoint> = {};
  recs.forEach((r) => {
    let best = 0, vol = 0, reps = 0;
    const unit = r.unit || 'kg';
    // bodyweight sets: load = bodyweight ± w; band sets count reps only (assist unknown)
    const bw = r.type === 'bw' ? bwKgOn(all, r.date!) : null;
    const bwU = bw == null ? null : convW(bw, 'kg', unit);
    (r.sets || []).forEach((s: any) => {
      reps += s.r || 0;
      let load: number | null = s.w ?? null;
      if (r.type === 'bw') {
        load = bwU == null || s.m === 'band' ? null : s.m === 'add' ? bwU + (s.w || 0) : s.m === 'machine' ? bwU - (s.w || 0) : bwU;
      }
      if (load != null) { best = Math.max(best, e1rm(load, s.r)); vol += load * (s.r || 0); }
    });
    const cur = byDate[r.date!];
    if (!cur || (r.ts ?? 0) > cur.ts) byDate[r.date!] = { date: r.date!, e1rm: best, vol, unit, ts: r.ts ?? 0, reps };
  });
  const out = Object.values(byDate).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (out.length) {
    const u = out[out.length - 1].unit;
    out.forEach((d) => { d.e1rm = convW(d.e1rm, d.unit, u); d.vol = convW(d.vol, d.unit, u); d.unit = u; });
  }
  return out;
}
export const liftExerciseOf = (r: Rec) => (isLiftRec(r) ? String(r.key).split(':').slice(-1)[0] : null);
export function weightExerciseIds() {
  const ids = new Set<string>();
  Object.values(P.phases).forEach((ph) => Object.values(ph.sessions).forEach((s) => (s.work || []).forEach((it) => {
    if ((it.repRange && it.reps !== 'AMRAP') || exType(it) === 'bw') ids.add(it.exerciseId);
  })));
  return [...ids];
}
export const MEASURES = [
  { k: 'bw', label: 'Bodyweight', unit: 'kg' },
  { k: 'waist', label: 'Waist', unit: 'cm' },
  { k: 'chest', label: 'Chest', unit: 'cm' },
  { k: 'hips', label: 'Hips', unit: 'cm' },
  { k: 'arm', label: 'Arm', unit: 'cm' },
  { k: 'thigh', label: 'Thigh', unit: 'cm' },
];
export const round1 = (v: number) => +v.toFixed(1);
