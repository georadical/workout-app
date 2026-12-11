// Timer engine (Rest / Intervals / EMOM / Circuit), ported from the classic app.
import { P, CIRCUITS, exName, type CircuitCfg } from './catalog';
import { todayStr } from './logic';
import { app } from './state.svelte';

export type Mode = 'rest' | 'int' | 'emom' | 'circuit';
type PhaseKind = 'rest' | 'work' | 'prep';
type QItem = { label: string; sec: number; kind: PhaseKind; exId?: string; round?: number; total?: number; set?: number; setTotal?: number; exIdx?: number; exTotal?: number; roundRest?: boolean };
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
  emom = $state({ emomSec: 60, emomRounds: 10 });
  circuit = $state<CircuitCfg>({ prep: 10, work: 40, rest: 15, rounds: 4, restRound: 60 });
  circuitList = $state<string[]>([]);
  circuitName = $state('Custom');

  running = $state(false);
  paused = $state(false);
  tag = $state('Ready');
  time = $state('01:00');
  rounds = $state('');
  next = $state('');
  frac = $state(1); // ring fill 1 → 0
  pulse = $state(false);
  accent = $state(COL.rest);
  videoUrl = $state<string | null>(null);
  showRestartRest = $state(false);
  wakeOn = $state(false);

  private queue: QItem[] = [];
  private idx = 0;
  private phaseEnd = 0;
  private phaseDur = 0;
  private pauseRemain = 0;
  private raf = 0;
  private lastWhole = -1;
  private wakeLock: any = null;
  private circuitStartTs = 0;
  private circuitPausedMs = 0;
  private circuitPauseAt = 0;

  constructor() {
    if (typeof document !== 'undefined')
      document.addEventListener('visibilitychange', () => { if (this.running && !this.paused && document.visibilityState === 'visible') this.acquireWake(); });
  }

  get configVisible() { return !(this.running || this.paused); }

  previewSec() {
    if (this.mode === 'rest') return this.restSec;
    if (this.mode === 'int') return this.int.prep > 0 ? this.int.prep : this.int.work;
    if (this.mode === 'circuit') return this.circuit.prep > 0 ? this.circuit.prep : this.circuit.work;
    return this.emom.emomSec;
  }
  drawIdle() {
    this.accent = COL[this.mode === 'rest' ? 'rest' : 'work'];
    this.tag = 'Ready'; this.time = fmt(this.previewSec()); this.pulse = false; this.frac = 1;
    this.rounds = ''; this.next = ''; this.videoUrl = null; this.showRestartRest = false;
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
    } else if (this.mode === 'emom') {
      const c = this.emom; for (let r = 1; r <= c.emomRounds; r++) q.push({ label: 'EMOM', sec: c.emomSec, kind: 'work', round: r, total: c.emomRounds });
    } else {
      const c = this.circuit; const list = this.circuitList;
      if (c.prep > 0) q.push({ label: 'Get ready', sec: c.prep, kind: 'prep' });
      for (let r = 1; r <= c.rounds; r++) {
        list.forEach((exId, ei) => {
          q.push({ label: exName(exId), sec: c.work, kind: 'work', exId, round: r, total: c.rounds, exIdx: ei + 1, exTotal: list.length });
          if (c.rest > 0 && ei < list.length - 1) q.push({ label: 'Rest', sec: c.rest, kind: 'rest' });
        });
        if (c.restRound > 0 && r < c.rounds) q.push({ label: 'Round rest', sec: c.restRound, kind: 'rest', roundRest: true });
      }
    }
    this.queue = q;
  }

  private startPhase(i: number) {
    this.idx = i; const ph = this.queue[i];
    this.phaseDur = ph.sec; this.phaseEnd = performance.now() + ph.sec * 1000;
    this.accent = COL[ph.kind]; this.tag = ph.label;
    let rd = '';
    if (ph.exTotal) rd += `Ej ${ph.exIdx}/${ph.exTotal}`;
    if (ph.round) rd += (rd ? ' · ' : '') + `R${ph.round}/${ph.total}`;
    if ((ph.setTotal || 0) > 1) rd += (rd ? ' · ' : '') + `S${ph.set}/${ph.setTotal}`;
    this.rounds = rd;
    const nx = this.queue[i + 1]; this.next = nx ? 'Next: ' + nx.label : '';
    this.videoUrl = ph.kind === 'work' && ph.exId ? P.exercises[ph.exId]?.videoUrl || null : null;
    this.showRestartRest = this.mode === 'circuit' && ph.kind === 'rest';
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
    this.next = ''; this.videoUrl = null; this.showRestartRest = false;
  }
  private finish() {
    const wasCircuit = this.mode === 'circuit';
    this.stopVisual('Done!');
    if (wasCircuit) { this.logCircuitCardio(); this.circuitStartTs = 0; }
  }
  private logCircuitCardio() {
    const pausedMs = this.circuitPausedMs + (this.circuitPauseAt ? Date.now() - this.circuitPauseAt : 0);
    const sec = this.circuitStartTs ? Math.max(0, Date.now() - this.circuitStartTs - pausedMs) / 1000 : this.queue.reduce((a, p) => a + p.sec, 0);
    const min = Math.max(1, Math.round(sec / 60));
    const key = app.circuitCardioKey;
    app.save({ id: `${key}:${todayStr()}:${Date.now()}`, key, date: todayStr(), ts: Date.now(), kind: 'cardio', fields: { min, modality: this.circuitName || 'Circuit' } });
  }

  start() {
    initAudio();
    if (this.paused) {
      this.paused = false;
      if (this.circuitPauseAt) { this.circuitPausedMs += Date.now() - this.circuitPauseAt; this.circuitPauseAt = 0; }
      this.phaseEnd = performance.now() + this.pauseRemain; this.acquireWake(); this.loop(); return;
    }
    if (this.mode === 'circuit' && !this.circuitList.length) { this.tag = 'Add exercises first'; return; }
    this.buildQueue(); if (!this.queue.length) return;
    this.running = true; this.paused = false;
    if (this.mode === 'circuit') { this.circuitStartTs = Date.now(); this.circuitPausedMs = 0; this.circuitPauseAt = 0; }
    this.acquireWake(); this.startPhase(0);
  }
  pause() {
    if (!this.running || this.paused) return;
    this.paused = true;
    if (this.mode === 'circuit' && this.circuitStartTs) this.circuitPauseAt = Date.now();
    this.pauseRemain = this.phaseEnd - performance.now(); cancelAnimationFrame(this.raf); this.releaseWake(); this.pulse = false;
  }
  toggle() { if (this.running && !this.paused) this.pause(); else this.start(); }
  reset() { this.running = false; this.paused = false; cancelAnimationFrame(this.raf); this.releaseWake(); this.drawIdle(); }
  restartRest() {
    if (!this.running || this.paused) return;
    const ph = this.queue[this.idx]; if (!ph || ph.kind !== 'rest') return;
    this.phaseEnd = performance.now() + this.phaseDur * 1000; this.lastWhole = -1;
  }
  endCircuitNow() {
    if (this.mode !== 'circuit' || !(this.running || this.paused)) return;
    this.logCircuitCardio(); this.circuitStartTs = 0; this.stopVisual('Saved!');
  }
  setMode(m: Mode) { if (this.running || this.paused) this.reset(); this.mode = m; this.drawIdle(); }
  openRest(sec: number) { this.mode = 'rest'; this.restSec = sec; this.open = true; this.reset(); this.start(); }
  show() { this.open = true; this.idleRefresh(); }

  /* circuits */
  selectCircuit(val: string) {
    if (val === 'new') { this.circuitList = []; this.circuitName = 'Custom'; return; }
    const lib = val.startsWith('lib:') ? CIRCUITS[val.slice(4)] : val.startsWith('cus:') ? app.circuits[val.slice(4)] : null;
    if (lib) { this.circuitList = [...lib.exercises]; this.circuitName = val.slice(4); Object.assign(this.circuit, lib.defaults); }
    this.idleRefresh();
  }
  saveCircuit(name: string) {
    name = name.trim(); if (!name || !this.circuitList.length) return false;
    app.circuits[name] = { exercises: [...this.circuitList], defaults: { ...this.circuit } };
    app.saveCircuits(); this.circuitName = name; return true;
  }
  deleteCircuit(name: string) { delete app.circuits[name]; app.saveCircuits(); this.circuitList = []; }
  /* saved interval timers */
  saveTimer(name: string) {
    name = name.trim(); if (!name) return false;
    const cfg: Record<string, number> = {}; INT_KEYS.forEach((k) => (cfg[k] = this.int[k])); app.timers[name] = cfg; app.saveTimers(); return true;
  }
  loadTimer(name: string) { const c = app.timers[name]; if (!c) return; INT_KEYS.forEach((k) => { if (c[k] != null) this.int[k] = c[k]; }); this.idleRefresh(); }
  deleteTimer(name: string) { if (app.timers[name]) { delete app.timers[name]; app.saveTimers(); } }
}

export const timer = new Timer();
