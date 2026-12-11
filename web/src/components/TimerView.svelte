<script lang="ts">
  import { P, CIRCUITS, CIRCUIT_CATS, equipOf } from '$lib/catalog';
  import { app } from '$lib/state.svelte';
  import { timer, fmt, type Mode } from '$lib/timer.svelte';
  import * as Sheet from '$lib/components/ui/sheet';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { NativeSelect } from '$lib/components/ui/native-select';
  import Play from '@lucide/svelte/icons/play';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import X from '@lucide/svelte/icons/x';
  import Plus from '@lucide/svelte/icons/plus';
  import Zap from '@lucide/svelte/icons/zap';
  import { cn } from '$lib/utils';
  import Stepper from './Stepper.svelte';
  import EquipIcon from './EquipIcon.svelte';

  const RING = 2 * Math.PI * 44;
  const chips = [[30, '30', 's'], [60, '60', 's'], [90, '90', 's'], [120, '2:00', 'min'], [180, '3:00', 'min']] as const;
  const modes: [Mode, string][] = [['rest', 'Rest'], ['int', 'Intervals'], ['emom', 'EMOM'], ['circuit', 'Circuit']];
  let timerSel = $state('');
  let timerName = $state('');
  let circuitSel = $state('');
  let circuitName = $state('');
  let addOpen = $state(false);
  const idle = () => timer.idleRefresh();
  const startLabel = $derived(timer.running && !timer.paused ? 'Pause' : timer.paused ? 'Resume' : 'Start');
  const showCfg = $derived(timer.configVisible);
</script>

<Sheet.Root bind:open={timer.open}>
  <Sheet.Content side="full" id="timer" class="gap-0" style="--phase:{timer.accent}">
    <div class="flex items-center justify-between px-5 pt-3.5 pb-1.5">
      <div id="wakeBadge2" class={cn('flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] uppercase tracking-[.1em]', timer.wakeOn ? 'border-success/30 text-success' : 'text-dim')}>
        <span class={cn('size-1.5 rounded-full', timer.wakeOn ? 'bg-success' : 'bg-dim')}></span>Screen
      </div>
      <Sheet.Title class="sr-only">Timer</Sheet.Title>
      <Sheet.Close>
        {#snippet child({ props })}<Button {...props} id="tClose" variant="outline" size="sm" class="rounded-full bg-card">Close <X /></Button>{/snippet}
      </Sheet.Close>
    </div>

    <div class="mx-auto flex w-full max-w-[560px] min-h-0 flex-1 flex-col overflow-y-auto">
      <div class="flex min-h-[40vh] flex-col items-center justify-center px-5 py-2">
        <div id="tTag" class="mb-1.5 h-5 text-[15px] font-bold uppercase tracking-[.28em] text-phase">{timer.tag}</div>
        <div class="relative aspect-square w-[min(74vw,300px)]">
          <svg viewBox="0 0 100 100" class="size-full -rotate-90">
            <circle cx="50" cy="50" r="44" fill="none" stroke="var(--secondary)" stroke-width="9" />
            <circle id="ring" cx="50" cy="50" r="44" fill="none" stroke="var(--phase)" stroke-width="9" stroke-linecap="round"
              stroke-dasharray={RING.toFixed(2)} stroke-dashoffset={(RING * (1 - timer.frac)).toFixed(1)} style="transition: stroke .4s" />
          </svg>
          <div class="absolute inset-0 flex flex-col items-center justify-center">
            <div id="tTime" class={cn('tabular text-[clamp(52px,18vw,86px)] leading-none font-extrabold tracking-tight', timer.pulse && 'pulse-scale')}>{timer.time}</div>
            <div id="tRounds" class="tabular mt-3 text-xl font-medium text-muted-foreground">{timer.rounds}</div>
            <div id="tNext" class="mt-1 h-4 text-xs uppercase tracking-[.16em] text-dim">{timer.next}</div>
          </div>
        </div>
        {#if timer.videoUrl}
          <Button id="tVideo" variant="outline" size="sm" class="mt-3 rounded-full text-phase" href={timer.videoUrl} target="_blank" rel="noopener"><Play />Ver técnica</Button>
        {/if}
        {#if timer.showRestartRest}
          <Button id="tRestartRest" variant="outline" size="sm" class="mt-2.5 rounded-full text-primary" onclick={() => timer.restartRest()}><RotateCcw />Reiniciar descanso</Button>
        {/if}
      </div>

      {#if showCfg}
        <div class="px-5 pt-1">
          {#if timer.mode === 'rest'}
            <div id="cfgRest" class="mb-2.5 flex flex-wrap gap-2">
              {#each chips as [s, big, small]}
                <button class={cn('chip min-w-14 flex-1 rounded-xl border px-1 py-3 text-center text-[15px] font-bold tabular', timer.restSec === s ? 'sel border-transparent bg-phase text-primary-foreground' : 'bg-card')}
                  data-s={s} onclick={() => { timer.restSec = s; idle(); }}>
                  {big}<small class="mt-0.5 block text-[9px] font-semibold uppercase tracking-[.08em] opacity-70">{small}</small>
                </button>
              {/each}
            </div>
          {:else if timer.mode === 'int'}
            <div id="cfgInt" class="flex flex-col gap-2.5">
              <NativeSelect id="timerSel" bind:value={timerSel} onchange={() => timerSel && timer.loadTimer(timerSel)}>
                <option value="">Saved timers…</option>
                {#each Object.keys(app.timers) as n}<option value={n}>{n}</option>{/each}
              </NativeSelect>
              <Button id="tabataPreset" variant="ghost" class="border border-dashed" onclick={() => { Object.assign(timer.int, { prep: 10, work: 20, rest: 10, rounds: 8, sets: 1, restSet: 60, cooldown: 0 }); idle(); }}><Zap />Tabata · 20s / 10s × 8</Button>
              <div class="flex gap-2.5"><Stepper label="Prepare" bind:value={timer.int.prep} step={5} min={0} max={120} onchange={idle} /><Stepper label="Work" bind:value={timer.int.work} step={5} min={5} max={600} onchange={idle} /></div>
              <div class="flex gap-2.5"><Stepper label="Rest" bind:value={timer.int.rest} step={5} min={0} max={600} onchange={idle} /><Stepper label="Rounds" bind:value={timer.int.rounds} min={1} max={99} seconds={false} onchange={idle} /></div>
              <div class="flex gap-2.5"><Stepper label="Sets" bind:value={timer.int.sets} min={1} max={20} seconds={false} onchange={idle} /><Stepper label="Set rest" bind:value={timer.int.restSet} step={5} min={0} max={600} onchange={idle} /></div>
              <div class="flex gap-2.5"><Stepper label="Cooldown" bind:value={timer.int.cooldown} step={5} min={0} max={600} onchange={idle} /><div class="flex-1"></div></div>
              <div class="flex gap-2">
                <Input id="timerName" placeholder="Name this timer" autocapitalize="words" bind:value={timerName} />
                <Button id="saveTimerGo" variant="outline" onclick={() => { if (timer.saveTimer(timerName)) { timerSel = timerName.trim(); timerName = ''; } }}>Save</Button>
                <Button id="delTimerGo" variant="outline" class="text-destructive" onclick={() => { timer.deleteTimer(timerSel); timerSel = ''; }}>Del</Button>
              </div>
            </div>
          {:else if timer.mode === 'emom'}
            <div id="cfgEmom" class="flex gap-2.5">
              <Stepper label="Round length" bind:value={timer.emom.emomSec} step={5} min={10} max={300} onchange={idle} />
              <Stepper label="Rounds" bind:value={timer.emom.emomRounds} min={1} max={60} seconds={false} onchange={idle} />
            </div>
          {:else}
            <div id="cfgCircuit" class="flex flex-col gap-2.5">
              <NativeSelect id="circuitSel" bind:value={circuitSel} onchange={() => timer.selectCircuit(circuitSel)}>
                <option value="">— Choose / build —</option>
                <optgroup label="Library">{#each Object.keys(CIRCUITS) as n}<option value="lib:{n}">{n}</option>{/each}</optgroup>
                {#if Object.keys(app.circuits).length}<optgroup label="My circuits">{#each Object.keys(app.circuits) as n}<option value="cus:{n}">{n}</option>{/each}</optgroup>{/if}
                <option value="new">＋ New (build your own)</option>
              </NativeSelect>
              <div id="circuitList" class="flex flex-col gap-1.5">
                {#each timer.circuitList as id, i (i + id)}
                  <div class="flex items-center gap-2 rounded-md border bg-secondary px-2.5 py-2">
                    <EquipIcon {id} class="size-5 text-primary" />
                    <span class="min-w-0 flex-1 truncate text-sm font-semibold">{P.exercises[id]?.name || id}</span>
                    {#if P.exercises[id]?.videoUrl}<a class="px-1.5 text-muted-foreground" href={P.exercises[id].videoUrl} target="_blank" rel="noopener" aria-label="Video"><Play class="size-4" /></a>{/if}
                    <button class="px-1 text-destructive" aria-label="Remove" onclick={() => { timer.circuitList.splice(i, 1); idle(); }}><X class="size-4" /></button>
                  </div>
                {:else}
                  <div class="text-[13px] text-dim">No exercises yet — add some below.</div>
                {/each}
              </div>
              <Button id="circuitAddBtn" variant="dashed" onclick={() => (addOpen = !addOpen)}><Plus />Add exercise</Button>
              {#if addOpen}
                <div id="circuitAddPanel" class="rounded-xl border bg-card p-3">
                  {#each CIRCUIT_CATS as cat}
                    <div class="mt-2 mb-1.5 text-[11px] font-bold uppercase tracking-[.08em] text-muted-foreground">{cat.name}</div>
                    <div class="flex flex-col gap-1.5">
                      {#each cat.ids.filter((id) => P.exercises[id]) as id}
                        <button class="swopt rounded-md border bg-secondary px-3 py-2.5 text-left text-sm font-semibold active:bg-accent" onclick={() => { timer.circuitList.push(id); idle(); }}>
                          {P.exercises[id].name}<small class="block text-[11px] font-medium text-dim">{P.exercises[id].equip || equipOf(id)}</small>
                        </button>
                      {/each}
                    </div>
                  {/each}
                </div>
              {/if}
              <div class="flex gap-2.5"><Stepper label="Prepare" bind:value={timer.circuit.prep} step={5} min={0} max={120} onchange={idle} /><Stepper label="Work" bind:value={timer.circuit.work} step={5} min={5} max={600} onchange={idle} /></div>
              <div class="flex gap-2.5"><Stepper label="Rest" bind:value={timer.circuit.rest} step={5} min={0} max={600} onchange={idle} /><Stepper label="Rounds" bind:value={timer.circuit.rounds} min={1} max={50} seconds={false} onchange={idle} /></div>
              <div class="flex gap-2.5"><Stepper label="Round rest" bind:value={timer.circuit.restRound} step={5} min={0} max={600} onchange={idle} /><div class="flex-1"></div></div>
              <div class="flex gap-2">
                <Input id="circuitName2" placeholder="Name this circuit" autocapitalize="words" bind:value={circuitName} />
                <Button id="saveCircuitGo" variant="outline" onclick={() => { const n = circuitName.trim(); if (timer.saveCircuit(n)) { circuitSel = 'cus:' + n; circuitName = ''; } }}>Save</Button>
                <Button id="delCircuitGo" variant="outline" class="text-destructive" onclick={() => { if (circuitSel.startsWith('cus:')) { timer.deleteCircuit(circuitSel.slice(4)); circuitSel = ''; } }}>Del</Button>
              </div>
            </div>
          {/if}
        </div>
      {/if}
    </div>

    <div class="mx-auto flex w-full max-w-[560px] gap-3 px-5 pt-1.5 pb-3">
      <Button id="tReset" variant="outline" class="h-14 basis-[32%] rounded-2xl bg-card text-base font-extrabold uppercase tracking-[.08em]" onclick={() => timer.reset()}>Reset</Button>
      <Button id="tStart" class="h-14 flex-1 rounded-2xl bg-phase text-base font-extrabold uppercase tracking-[.08em] text-primary-foreground hover:bg-phase/90" onclick={() => timer.toggle()}>{startLabel}</Button>
      {#if timer.mode === 'circuit' && (timer.running || timer.paused)}
        <Button id="tFinish" variant="destructive" class="h-14 flex-1 rounded-2xl text-base font-extrabold uppercase tracking-[.08em]" onclick={() => timer.endCircuitNow()}>Finalizar</Button>
      {/if}
    </div>
    <div class="safe-b flex border-t bg-card">
      {#each modes as [m, label]}
        <button data-mode={m} class={cn('-mt-px flex-1 border-t-2 px-1 py-3.5 text-[11px] font-bold uppercase tracking-[.1em]', timer.mode === m ? 'active border-t-phase text-phase' : 'border-t-transparent text-muted-foreground')}
          onclick={() => timer.setMode(m)}>{label}</button>
      {/each}
    </div>
  </Sheet.Content>
</Sheet.Root>
