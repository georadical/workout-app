// Food log: one record per meal, usually written by Claude through the MCP
// connector (server/mcp.js, tool log_meal), synced to the phone like any record.
//
// Record: { id: 'meal:<uuid>', key: 'meal', kind: 'meal', date, ts, updatedAt,
//           name, kcal, p, c, f, items?: [{ name, amount?, kcal, p, c, f }], src?, deleted? }
// A removed meal stays as a tombstone (deleted: true) so the removal syncs.
import type { Rec } from './db';

export const MEAL_KEY = 'meal';
export type Macros = { kcal: number; p: number; c: number; f: number };

export const isMeal = (r: Rec) => r.key === MEAL_KEY && !r.deleted && !!r.date;
export function mealsOn(all: Rec[], date: string) {
  return all.filter((r) => isMeal(r) && r.date === date).sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0));
}
export function totals(meals: Rec[]): Macros {
  const t = { kcal: 0, p: 0, c: 0, f: 0 };
  meals.forEach((m) => { t.kcal += +m.kcal || 0; t.p += +m.p || 0; t.c += +m.c || 0; t.f += +m.f || 0; });
  return { kcal: Math.round(t.kcal), p: Math.round(t.p), c: Math.round(t.c), f: Math.round(t.f) };
}
/** Protein grams per day from meals (only days that have meals). */
export function mealProteinByDay(all: Rec[]): Record<string, number> {
  const out: Record<string, number> = {};
  all.filter(isMeal).forEach((m) => (out[m.date!] = (out[m.date!] || 0) + (+m.p || 0)));
  Object.keys(out).forEach((d) => (out[d] = Math.round(out[d])));
  return out;
}
