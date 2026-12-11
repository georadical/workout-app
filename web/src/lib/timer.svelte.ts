// Timer engine (Rest / Intervals), ported from the classic app.
import { app } from './state.svelte';
import { allRecords } from './db';
import { CARDIO_KEY, estimateKcal, latestBwKg, newCardioId } from './cardio';
import { round1, todayStr } from './logic';

export type Mode = 'rest' | 'int';
type PhaseKind = 'rest' | 'work' | 'prep';
type QItem = { label: string; sec: number; kind: PhaseKind; round?: number; total?: number; set?: number; setTotal?: number };
export const COL: Record<string, string> = { rest: '#3BC9DB', work: '#FF5A5F', prep: '#FFB020', done: '#7CE38B' };
export const INT_KEYS = ['prep', 'work', 'rest', 'rounds', 'sets', 'restSet', 'cooldown'] as const;

let audioCtx: AudioContext | null = null;
function initAudio() {
  if (!audioCtx) { const AC = window.AudioContext || (window as any).webkitAudioContext; if (AC) audioCtx = new AC(); }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}
function beep(f = 880, d = 0.12, v = 0.5, type: OscillatorType = 'sine') {
  if (!audioCtx) return;
  const t = audioCtx.currentTime, o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + d + 0.02);
}
const tick = () => beep(760, 0.08, 0.35, 'square');
const goBeep = () => beep(560, 0.18, 0.5);
const finishBeep = () => { beep(660, 0.15, 0.5); setTimeout(() => beep(880, 0.15, 0.5), 160); setTimeout(() => beep(1100, 0.3, 0.55), 320); };

export const fmt = (s: number) => { s = Math.max(0, Math.ceil(s)); const m = Math.floor(s / 60), ss = s % 60; return (m < 10 ? '0' : '') + m + ':' + (ss < 10 ? '0' : '') + ss; };

class Timer {
  open = $state(false);
  mode = $state<Mode>('rest');
  restSec = $state(60);
  int = $state({ prep: 10, work: 30, rest: 15, rounds: 8, sets: 1, restSet: 60, cooldown: 0 });
  /** true while the Intervals config is the untouched HIIT preset; finishing it saves a cardio record */
  hiit = $state(false);
  private logHiit = false;

  running = $state(false);
  paused = $state(false);
  tag = $state('Ready');
  time = $state('01:00');
  rounds = $state('');
  next = $state('');
  frac = $state(1); // ring fill 1 → 0
  pulse = $state(false);
  accent = $state(COL.rest);
  wakeOn = $state(false);

  private queue: QItem[] = [];
  private idx = 0;
  private phaseEnd = 0;
  private phaseDur = 0;
  private pauseRemain = 0;
  private raf = 0;
  private lastWhole = -1;
  private wakeLock: any = null;

  constructor() {
    if (typeof document !== 'undefined')
      document.addEventListener('visibilitychange', () => { if (this.running && !this.paused && document.visibilityState === 'visible') this.acquireWake(); });
  }

  get configVisible() { return !(this.running || this.paused); }

  previewSec() {
    if (this.mode === 'rest') return this.restSec;
    return this.int.prep > 0 ? this.int.prep : this.int.work;
  }
  drawIdle() {
    this.accent = COL[this.mode === 'rest' ? 'rest' : 'work'];
    this.tag = 'Ready'; this.time = fmt(this.previewSec()); this.pulse = false; this.frac = 1;
    this.rounds = ''; this.next = '';
  }
  idleRefresh() { if (!this.running && !this.paused) this.drawIdle(); }

  private async acquireWake() {
    try { if ('wakeLock' in navigator) { this.wakeLock = await (navigator as any).wakeLock.request('screen'); this.wakeOn = true; this.wakeLock.addEventListener('release', () => { this.wakeOn = false; }); } } catch { /* not allowed */ }
  }
  private releaseWake() { if (this.wakeLock) { this.wakeLock.release().catch(() => {}); this.wakeLock = null; } this.wakeOn = false; }

  private buildQueue() {
    const q: QItem[] = [];
    if (this.mode === 'rest') q.push({ label: 'Rest', sec: this.restSec, kind: 'rest' });
    else if (this.mode === 'int') {
      const c = this.int; const sets = c.sets || 1;
      if (c.prep > 0) q.push({ label: 'Get ready', sec: c.prep, kind: 'prep' });
      for (let st = 1; st <= sets; st++) {
        for (let r = 1; r <= c.rounds; r++) {
          q.push({ label: 'Work', sec: c.work, kind: 'work', round: r, total: c.rounds, set: st, setTotal: sets });
          if (c.rest > 0 && r < c.rounds) q.push({ label: 'Rest', sec: c.rest, kind: 'rest', round: r, total: c.rounds, set: st, setTotal: sets });
        }
        if (c.restSet > 0 && st < sets) q.push({ label: 'Set rest', sec: c.restSet, kind: 'rest', set: st, setTotal: sets });
      }
      if (c.cooldown > 0) q.push({ label: 'Cooldown', sec: c.cooldown, kind: 'prep' });
    }
    this.queue = q;
  }

  private startPhase(i: number) {
    this.idx = i; const ph = this.queue[i];
    this.phaseDur = ph.sec; this.phaseEnd = performance.now() + ph.sec * 1000;
    this.accent = COL[ph.kind]; this.tag = ph.label;
    let rd = '';
    if (ph.round) rd += (rd ? ' · ' : '') + `R${ph.round}/${ph.total}`;
    if ((ph.setTotal || 0) > 1) rd += (rd ? ' · ' : '') + `S${ph.set}/${ph.setTotal}`;
    this.rounds = rd;
    const nx = this.queue[i + 1]; this.next = nx ? 'Next: ' + nx.label : '';
    goBeep(); this.lastWhole = -1; this.loop();
  }
  private loop = () => {
    if (!this.running || this.paused) return;
    const rem = this.phaseEnd - performance.now(), sec = rem / 1000;
    this.frac = Math.max(0, Math.min(1, rem / (this.phaseDur * 1000)));
    this.time = fmt(sec);
    const w = Math.ceil(sec);
    if (w !== this.lastWhole) { this.lastWhole = w; if (w <= 3 && w > 0) { tick(); this.pulse = true; } else this.pulse = false; }
    if (rem <= 0) { if (this.idx < this.queue.length - 1) this.startPhase(this.idx + 1); else { this.finish(); return; } }
    this.raf = requestAnimationFrame(this.loop);
  };
  private stopVisual(tag: string) {
    this.running = false; this.paused = false; cancelAnimationFrame(this.raf); finishBeep(); this.releaseWake();
    this.accent = COL.done; this.tag = tag; this.time = '00:00'; this.pulse = false; this.frac = 0;
    this.next = '';
  }
  private finish() {
    if (this.logHiit) { this.logHiit = false; this.stopVisual('Saved!'); this.saveHiit(); }
    else this.stopVisual('Done!');
  }
  /** HIIT preset: 10 × 30 s on / 30 s off, as in session D. */
  setHiit() { Object.assign(this.int, { prep: 10, work: 30, rest: 30, rounds: 10, sets: 1, restSet: 60, cooldown: 0 }); this.hiit = true; this.idleRefresh(); }
  private async saveHiit() {
    const sec = this.queue.filter((p) => p.kind !== 'prep').reduce((a, p) => a + p.sec, 0);
    const min = Math.max(1, Math.round(sec / 60));
    const bwKg = latestBwKg(await allRecords());
    const est = estimateKcal('hiit', { min }, bwKg);
    const ts = Date.now();
    await app.save({
      id: newCardioId(), key: CARDIO_KEY, kind: 'cardio', date: todayStr(), ts, updatedAt: ts,
      modality: 'hiit', fields: { min }, bwKg: bwKg != null ? round1(bwKg) : null,
      kcal: est != null ? Math.round(est) : null, kcalEst: est != null ? Math.round(est) : null, kcalSrc: 'est',
    });
  }

  start() {
    initAudio();
    if (this.paused) {
      this.paused = false;
      this.phaseEnd = performance.now() + this.pauseRemain; this.acquireWake(); this.loop(); return;
    }
    this.buildQueue(); if (!this.queue.length) return;
    this.running = true; this.paused = false; this.logHiit = this.mode === 'int' && this.hiit;
    this.acquireWake(); this.startPhase(0);
  }
  pause() {
    if (!this.running || this.paused) return;
    this.paused = true;
    this.pauseRemain = this.phaseEnd - performance.now(); cancelAnimationFrame(this.raf); this.releaseWake(); this.pulse = false;
  }
  toggle() { if (this.running && !this.paused) this.pause(); else this.start(); }
  reset() { this.logHiit = false; this.running = false; this.paused = false; cancelAnimationFrame(this.raf); this.releaseWake(); this.drawIdle(); }
  setMode(m: Mode) { if (this.running || this.paused) this.reset(); this.mode = m; this.drawIdle(); }
  show() { this.open = true; this.idleRefresh(); }

  /* saved interval timers */
  saveTimer(name: string) {
    name = name.trim(); if (!name) return false;
    const cfg: Record<string, number> = {}; INT_KEYS.forEach((k) => (cfg[k] = this.int[k])); app.timers[name] = cfg; app.saveTimers(); return true;
  }
  loadTimer(name: string) { const c = app.timers[name]; if (!c) return; this.hiit = false; INT_KEYS.forEach((k) => { if (c[k] != null) this.int[k] = c[k]; }); this.idleRefresh(); }
  deleteTimer(name: string) { if (app.timers[name]) { delete app.timers[name]; app.saveTimers(); } }
}

export const timer = new Timer();
