// Standalone cardio log. One record per bout, independent of the strength
// sessions. Shape is sync-ready (stable id, updatedAt, flat fields).
//
// Record: { id: 'cardio:log:<uuid>', key: 'cardio:log', kind: 'cardio', date, ts, updatedAt,
//           modality: ModalityId, fields: {...}, bwKg, kcal, kcalEst, kcalSrc: 'est' | 'device' }
import type { Rec } from './db';
import { convW } from './logic';

export const CARDIO_KEY = 'cardio:log';

export type FieldKey = 'min' | 'km' | 'speed' | 'incline' | 'vmax' | 'watts' | 'intensity' | 'reps' | 'peakHr' | 'kcalDevice';
export type FieldDef = { k: FieldKey; label: string; unit: string; mode: 'decimal' | 'numeric'; required?: boolean };

const F: Record<FieldKey, FieldDef> = {
  min: { k: 'min', label: 'Time', unit: 'min', mode: 'decimal', required: true },
  km: { k: 'km', label: 'Distance', unit: 'km', mode: 'decimal' },
  speed: { k: 'speed', label: 'Avg speed', unit: 'km/h', mode: 'decimal' },
  incline: { k: 'incline', label: 'Incline', unit: '%', mode: 'decimal' },
  vmax: { k: 'vmax', label: 'Max speed', unit: 'km/h', mode: 'decimal' },
  watts: { k: 'watts', label: 'Avg power', unit: 'W', mode: 'numeric' },
  intensity: { k: 'intensity', label: 'Effort', unit: '', mode: 'numeric' },
  reps: { k: 'reps', label: 'Reps', unit: 'reps', mode: 'numeric' },
  peakHr: { k: 'peakHr', label: 'Peak HR', unit: 'bpm', mode: 'numeric' },
  kcalDevice: { k: 'kcalDevice', label: 'Machine kcal', unit: 'kcal', mode: 'numeric' },
};

export type ModalityId = 'treadmill' | 'bike' | 'burpees' | 'hiit';
export type Modality = { id: ModalityId; name: string; fields: FieldDef[]; note: string };

export const MODALITIES: Modality[] = [
  { id: 'treadmill', name: 'Treadmill', fields: [F.min, F.km, F.speed, F.incline, F.vmax, F.peakHr, F.kcalDevice],
    note: 'ACSM walking/running equation (speed + incline). Avg speed is taken from distance ÷ time when given.' },
  { id: 'bike', name: 'Bike', fields: [F.min, F.km, F.watts, F.intensity, F.vmax, F.peakHr, F.kcalDevice],
    note: 'ACSM cycling equation when power (W) is given; otherwise MET by effort (Compendium 2024).' },
  { id: 'burpees', name: 'Burpees', fields: [F.min, F.reps, F.peakHr],
    note: 'MET 8.0, vigorous calisthenics (Compendium 2024).' },
  { id: 'hiit', name: 'HIIT', fields: [F.min, F.peakHr, F.kcalDevice],
    note: 'MET 8.0, vigorous intervals on bike or rower (Compendium 2024). Saved by itself when the HIIT timer finishes.' },
];
export const modality = (id?: string) => MODALITIES.find((m) => m.id === id);

/** Bike effort when no power meter: MET values for stationary cycling. */
export const BIKE_EFFORT = [
  { v: 1, label: 'Easy', met: 4.8 },
  { v: 2, label: 'Moderate', met: 6.8 },
  { v: 3, label: 'Hard', met: 8.8 },
];

const kcalFromVO2 = (vo2: number, kg: number, min: number) => (vo2 * kg / 1000) * 5 * min; // ~5 kcal per L O2
const kcalFromMET = (met: number, kg: number, min: number) => met * kg * (min / 60);

/** Average speed in km/h: distance ÷ time if available, else the typed avg speed. */
export function avgSpeed(f: Partial<Record<FieldKey, number>>) {
  if (f.km && f.min) return f.km / (f.min / 60);
  return f.speed;
}

/** Gross kcal estimate, or null when there isn't enough data. */
export function estimateKcal(mod: ModalityId, f: Partial<Record<FieldKey, number>>, kg?: number | null): number | null {
  const min = f.min;
  if (!min || !kg) return null;
  if (mod === 'treadmill') {
    const kmh = avgSpeed(f);
    if (!kmh) return null;
    const S = (kmh * 1000) / 60; // m/min
    const G = (f.incline || 0) / 100;
    const vo2 = kmh <= 8 ? 0.1 * S + 1.8 * S * G + 3.5 : 0.2 * S + 0.9 * S * G + 3.5;
    return kcalFromVO2(vo2, kg, min);
  }
  if (mod === 'bike') {
    if (f.watts) return kcalFromVO2((1.8 * f.watts * 6.12) / kg + 7, kg, min);
    const e = BIKE_EFFORT.find((x) => x.v === f.intensity) || BIKE_EFFORT[1];
    return kcalFromMET(e.met, kg, min);
  }
  if (mod === 'burpees' || mod === 'hiit') return kcalFromMET(8.0, kg, min);
  return null;
}

/** Latest bodyweight in kg from the `body` records, or null. */
export function latestBwKg(all: Rec[]): number | null {
  const b = all.filter((r) => r.key === 'body' && r.m?.bw != null).sort((a, c) => (a.date! < c.date! ? -1 : a.date! > c.date! ? 1 : (a.ts ?? 0) - (c.ts ?? 0)));
  if (!b.length) return null;
  const last = b[b.length - 1];
  return convW(last.m.bw, last.bwUnit || 'kg', 'kg');
}

export const newCardioId = () => `${CARDIO_KEY}:${crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2)}`;
