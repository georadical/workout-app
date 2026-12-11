// Program + exercise catalog, merged exactly like the classic app's boot
// (mergeExtras, mergeEquiv, mergeCircuitMoves).
import programJson from './data/program.json';
import equivJson from './data/equiv.json';
import * as raw from './data/catalog-raw';

export type Exercise = { name: string; group?: string; muscles?: string; cue?: string; videoUrl?: string; equip?: string; type?: string };
export type WorkItem = {
  exerciseId: string; sets: number; repRange?: [number, number] | null; reps?: string | null;
  rir?: string | null; restSec: number; restLabel?: string; notes?: string | null; added?: boolean;
};
export type Phase = { code: string; name: string; description?: string; deloadWeek?: number | null; sessions: Record<string, { work: WorkItem[] }> };
export type Session = { title: string; focus: string; cardio?: { type: string; protocol: string; description: string } };
export type Program = {
  meta: any; hr: any;
  exercises: Record<string, Exercise>;
  exerciseGroups: { id: string; name: string; exerciseIds: string[] }[];
  sessions: Record<string, Session>;
  phases: Record<string, Phase>;
};

export const P: Program = structuredClone(programJson) as unknown as Program;
export const EQUIV = equivJson as unknown as {
  baseType: Record<string, string>;
  equivalents: Record<string, string[]>;
  newExercises: Record<string, Exercise>;
};
export const CIRCUIT_MOVES = raw.CIRCUIT_MOVES as Record<string, Exercise>;
export const CIRCUITS = raw.CIRCUITS as Record<string, { exercises: string[]; defaults: CircuitCfg }>;
export const CIRCUIT_CATS = raw.CIRCUIT_CATS as { name: string; ids: string[] }[];
export const ICON_SVG = raw.ICON_SVG as Record<string, string>;
const EQUIP_MAP = raw.EQUIP_MAP as Record<string, string>;
export type CircuitCfg = { prep: number; work: number; rest: number; rounds: number; restRound: number };

export function ytUrl(name: string) {
  return 'https://m.youtube.com/results?search_query=' + encodeURIComponent(name + ' proper form technique');
}

// mergeExtras
Object.assign(P.exercises, raw.EXTRA);
const EXTRA_GROUPS = raw.EXTRA_GROUPS as Record<string, string[]>;
P.exerciseGroups.forEach((g) => {
  if (EXTRA_GROUPS[g.id]) g.exerciseIds = [...new Set([...g.exerciseIds, ...EXTRA_GROUPS[g.id]])];
});
// mergeEquiv
Object.entries(EQUIV.newExercises || {}).forEach(([id, e]) => {
  if (!P.exercises[id]) P.exercises[id] = { name: e.name, group: e.group, muscles: e.muscles, cue: e.cue, videoUrl: ytUrl(e.name) };
  P.exercises[id].type = e.type;
  const g = P.exerciseGroups.find((x) => x.id === e.group);
  if (g && !g.exerciseIds.includes(id)) g.exerciseIds.push(id);
});
Object.entries(EQUIV.baseType || {}).forEach(([id, t]) => { if (P.exercises[id]) P.exercises[id].type = t; });
// mergeCircuitMoves
Object.entries(CIRCUIT_MOVES).forEach(([id, e]) => {
  if (!P.exercises[id]) P.exercises[id] = { name: e.name, group: 'circuit', muscles: e.muscles, cue: '', videoUrl: ytUrl(e.name), equip: e.equip };
});

export const exName = (id: string) => (P.exercises[id] || { name: id }).name;
export const exTypeCI = (id: string) => (P.exercises[id] || {}).type || 'isolation';

export function equipOf(id: string) {
  const ex = P.exercises[id];
  if (ex?.equip) return ex.equip;
  if (EQUIP_MAP[id]) return EQUIP_MAP[id];
  const n = (ex?.name || id).toLowerCase();
  if (/jump|sprint|rope|burpee|mountain|cardio|run/.test(n)) return 'cardio';
  if (/kettlebell|\bkb\b/.test(n)) return 'kettlebell';
  if (/barbell|deadlift|squat|press|row/.test(n)) return 'barbell';
  if (/dumbbell|\bdb\b/.test(n)) return 'dumbbell';
  if (/machine|cable|pulldown|pushdown/.test(n)) return 'machine';
  return 'bodyweight';
}
export const iconFor = (id: string) => ICON_SVG[equipOf(id)] || ICON_SVG.bodyweight;
