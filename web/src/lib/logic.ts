// Pure helpers ported from the classic app.
import { P, EQUIV, exTypeCI, type WorkItem } from './catalog';
import type { Rec } from './db';

export function localDS(x: Date) {
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
}
export const todayStr = () => localDS(new Date());
export function defaultCycle() { const d = new Date(); return d.getFullYear() + '-Q' + (Math.floor(d.getMonth() / 3) + 1); }

export type ExType = 'weight' | 'amrap' | 'time';
export function exType(it: WorkItem): ExType {
  if (it.reps === 'AMRAP') return 'amrap';
  if (!it.repRange && it.reps) return 'time';
  return 'weight';
}
/** Prescription text, split into main + secondary part like the classic `rxText`. */
export function rxParts(it: WorkItem): { main: string; rest: string } {
  const t = exType(it);
  const rir = it.rir != null ? ` @ RIR ${it.rir}` : '';
  const rest = it.restLabel || it.restSec + 's';
  if (t === 'amrap') return { main: `${it.sets} × AMRAP${rir}`, rest: ` · rest ${rest}` };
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
  const recs = all.filter((r) => r.id && !String(r.id).startsWith('__') && !String(r.key).startsWith('cardio:') && !String(r.key).startsWith('add:'));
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

export type LiftPoint = { date: string; e1rm: number; vol: number; unit: string; ts: number };
export function strengthByExercise(all: Rec[], exId: string): LiftPoint[] {
  const recs = all.filter((r) => r.type === 'weight' && String(r.key).split(':').slice(-1)[0] === exId && !String(r.key).startsWith('cardio:'));
  const byDate: Record<string, LiftPoint> = {};
  recs.forEach((r) => {
    let best = 0, vol = 0;
    const unit = r.unit || 'kg';
    (r.sets || []).forEach((s: any) => { if (s.w != null) { best = Math.max(best, e1rm(s.w, s.r)); vol += (s.w || 0) * (s.r || 0); } });
    const cur = byDate[r.date!];
    if (!cur || (r.ts ?? 0) > cur.ts) byDate[r.date!] = { date: r.date!, e1rm: best, vol, unit, ts: r.ts ?? 0 };
  });
  const out = Object.values(byDate).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (out.length) {
    const u = out[out.length - 1].unit;
    out.forEach((d) => { d.e1rm = convW(d.e1rm, d.unit, u); d.vol = convW(d.vol, d.unit, u); d.unit = u; });
  }
  return out;
}
export function weightExerciseIds() {
  const ids = new Set<string>();
  Object.values(P.phases).forEach((ph) => Object.values(ph.sessions).forEach((s) => (s.work || []).forEach((it) => {
    if (it.repRange && it.reps !== 'AMRAP') ids.add(it.exerciseId);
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
