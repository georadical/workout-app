// Recomposition tracking: weekly weight vs waist, daily protein, and the
// double-progression rule (top of the rep range on every set -> add load;
// 3 sessions without progress -> stall warning). Pure helpers.
import type { WorkItem } from './catalog';
import type { Rec } from './db';
import { convW, exType, localDS } from './logic';
import { mealProteinByDay } from './nutrition';

/* ---------- weekly weight + waist ---------- */
/** Monday (YYYY-MM-DD) of the week that contains `ds`. */
export function weekOf(ds: string) {
  const d = new Date(ds + 'T00:00:00');
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return localDS(d);
}
export type WeekPoint = { week: string; bw: number | null; waist: number | null };
/** Weekly averages of bodyweight (in `unit`) and waist (cm) from `body` records. */
export function weeklyBody(all: Rec[], unit: string): WeekPoint[] {
  const acc: Record<string, { bw: number[]; waist: number[] }> = {};
  all.filter((r) => r.key === 'body' && r.date && r.m).forEach((r) => {
    const w = (acc[weekOf(r.date!)] ||= { bw: [], waist: [] });
    if (r.m.bw != null) w.bw.push(convW(+r.m.bw, r.bwUnit || 'kg', unit));
    if (r.m.waist != null) w.waist.push(+r.m.waist);
  });
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  return Object.keys(acc).sort().map((week) => ({ week, bw: avg(acc[week].bw), waist: avg(acc[week].waist) }));
}

export type Verdict = { code: 'recomp' | 'cut' | 'gain' | 'bulk' | 'steady' | 'mixed'; text: string; dBw: number; dWaist: number; weeks: number };
/**
 * Compare the latest week with up to 4 weeks earlier (both need weight and waist).
 * Waist moves ≥ 0.5 cm and weight ≥ 1 kg (2 lb) count as a change.
 */
export function recompVerdict(weeks: WeekPoint[], unit: string): Verdict | null {
  const full = weeks.filter((w) => w.bw != null && w.waist != null);
  if (full.length < 2) return null;
  const last = full[full.length - 1];
  const base = full[Math.max(0, full.length - 5)];
  const dBw = last.bw! - base.bw!, dWaist = last.waist! - base.waist!;
  const wTol = unit === 'lb' ? 2 : 1;
  const waist = dWaist <= -0.5 ? -1 : dWaist >= 0.5 ? 1 : 0;
  const bw = dBw <= -wTol ? -1 : dBw >= wTol ? 1 : 0;
  const n = Math.round((+new Date(last.week) - +new Date(base.week)) / 6048e5);
  let code: Verdict['code'], text: string;
  if (waist < 0 && bw === 0) { code = 'recomp'; text = 'Recomp on track: waist down, weight stable.'; }
  else if (waist < 0) { code = bw < 0 ? 'cut' : 'recomp'; text = bw < 0 ? 'Losing fat: waist and weight both down.' : 'Waist down while weight goes up: likely muscle gain.'; }
  else if (waist > 0 && bw > 0) { code = 'gain'; text = 'Waist and weight both up: check calories.'; }
  else if (waist > 0) { code = 'mixed'; text = 'Waist up: check calories and protein.'; }
  else if (bw === 0) { code = 'steady'; text = 'No change yet: keep logging weekly.'; }
  else { code = bw > 0 ? 'bulk' : 'cut'; text = bw > 0 ? 'Weight up, waist stable.' : 'Weight down, waist stable.'; }
  return { code, text, dBw, dWaist, weeks: n };
}
/** Days since the last waist measurement, or null if never. */
export function daysSinceWaist(all: Rec[], today: string): number | null {
  const d = all.filter((r) => r.key === 'body' && r.m?.waist != null).map((r) => r.date!).sort().pop();
  return d ? Math.round((+new Date(today + 'T00:00:00') - +new Date(d + 'T00:00:00')) / 864e5) : null;
}

/* ---------- protein ---------- */
export const PROTEIN_GOAL_ID = '__protein__';
export const proteinId = (date: string) => `protein:${date}`;
/** Suggested daily goal: 1.8 g per kg of bodyweight, rounded to 5 g. */
export const suggestGoal = (bwKg: number | null) => (bwKg ? Math.round((bwKg * 1.8) / 5) * 5 : 140);
/** Protein per day: the sum of that day's meals when there are any, else the manual total. */
export function proteinByDay(all: Rec[]): Record<string, number> {
  const out: Record<string, number> = {};
  all.filter((r) => r.key === 'protein' && r.date && r.g != null).forEach((r) => (out[r.date!] = +r.g));
  return { ...out, ...mealProteinByDay(all) };
}

/* ---------- double progression ---------- */
const BW_REF_KG = 70; // weights reps vs added/assist load for bodyweight work
const setLoadKg = (st: any, type: string, unit: string) => {
  const w = convW(+(st.w || 0), unit, 'kg');
  if (type !== 'bw') return w;
  return BW_REF_KG + (st.m === 'add' ? w : st.m === 'machine' ? -w : st.m === 'band' ? -20 : 0);
};
/** Session score = Σ load × reps (kg). More reps or more load both raise it. */
export function sessionScore(r: Rec) {
  const t = r.type || 'weight';
  return (r.sets || []).reduce((a: number, st: any) => a + setLoadKg(st, t, r.unit || 'kg') * (st.r || 0), 0);
}

export type Hint = { kind: 'up' | 'stall'; text: string };
/**
 * Advice for today from previous sessions (`logs` of this exercise, before `date`).
 * up: last session hit the top of the rep range on every prescribed set.
 * stall: the last 3 sessions did not beat the session before them.
 */
export function progressionHint(it: WorkItem, logs: Rec[], date: string): Hint | null {
  const t = exType(it);
  if ((t !== 'weight' && t !== 'bw') || !it.repRange) return null;
  const done = logs.filter((r) => r.date! < date && r.sets?.length).sort((a, b) => (a.date! < b.date! ? -1 : 1));
  if (!done.length) return null;
  const last = done[done.length - 1];
  const top = it.repRange[1];
  const sets = last.sets as any[];
  if (sets.length >= it.sets && sets.every((s) => (s.r || 0) >= top)) {
    const u = last.unit || 'kg';
    const step = u === 'lb' ? '5 lb' : '2.5 kg';
    const m = sets[sets.length - 1]?.m;
    const text = t === 'weight' ? `All sets hit ${top} reps last time: add ${step} today.`
      : m === 'machine' || m === 'band' ? `All sets hit ${top} reps last time: use less assistance today.`
      : m === 'add' ? `All sets hit ${top} reps last time: add ${step} today.`
      : `All sets hit ${top} reps last time: go Weighted +${step} today.`;
    return { kind: 'up', text };
  }
  if (done.length >= 4) {
    const s = done.map(sessionScore);
    const base = s[s.length - 4];
    if (Math.max(...s.slice(-3)) <= base) return { kind: 'stall', text: 'No progress in 3 sessions: consider a lighter week, fewer sets or a swap.' };
  }
  return null;
}
