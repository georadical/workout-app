<script lang="ts">
  import { app } from '$lib/state.svelte';
  import { timer, type Mode } from '$lib/timer.svelte';
  import * as Sheet from '$lib/components/ui/sheet';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { NativeSelect } from '$lib/components/ui/native-select';
  import X from '@lucide/svelte/icons/x';
  import Zap from '@lucide/svelte/icons/zap';
  import Flame from '@lucide/svelte/icons/flame';
  import { cn } from '$lib/utils';
  import Stepper from './Stepper.svelte';

  const RING = 2 * Math.PI * 44;
  const chips = [[30, '30', 's'], [60, '60', 's'], [90, '90', 's'], [120, '2:00', 'min'], [180, '3:00', 'min']] as const;
  const modes: [Mode, string][] = [['rest', 'Rest'], ['int', 'Intervals']];
  let timerSel = $state('');
  let timerName = $state('');
  const idle = () => timer.idleRefresh();
  const intChanged = () => { timer.hiit = false; idle(); };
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

    <div class="mx-auto flex w-full max-w-[560px] min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pb-3 [&>*]:shrink-0">
      <div class="flex flex-col items-center justify-center px-5 py-2">
        <div id="tTag" class="mb-1.5 h-5 text-[15px] font-bold uppercase tracking-[.28em] text-phase">{timer.tag}</div>
        <div class="relative aspect-square w-[min(74vw,300px,46dvh)]">
          <svg viewBox="0 0 100 100" class="size-full -rotate-90">
            <circle cx="50" cy="50" r="44" fill="none" stroke="var(--secondary)" stroke-width="9" />
            <circle id="ring" cx="50" cy="50" r="44" fill="none" stroke="var(--phase)" stroke-width="9" stroke-linecap="round"
              stroke-dasharray={RING.toFixed(2)} stroke-dashoffset={(RING * (1 - timer.frac)).toFixed(1)} style="transition: stroke .4s" />
          </svg>
          <div class="absolute inset-0 flex flex-col items-center justify-center">
            <div id="tTime" class={cn('tabular text-[clamp(44px,min(18vw,13dvh),86px)] leading-none font-extrabold tracking-tight', timer.pulse && 'pulse-scale')}>{timer.time}</div>
            <div id="tRounds" class="tabular mt-3 text-xl font-medium text-muted-foreground">{timer.rounds}</div>
            <div id="tNext" class="mt-1 h-4 text-xs uppercase tracking-[.16em] text-dim">{timer.next}</div>
          </div>
        </div>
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
              <div class="flex flex-col gap-2">
                <Button id="hiitPreset" variant="ghost" class={cn('border border-dashed', timer.hiit && 'border-solid border-phase text-phase')} onclick={() => timer.setHiit()}><Flame />HIIT · 30s / 30s × 10</Button>
                <Button id="tabataPreset" variant="ghost" class="border border-dashed" onclick={() => { Object.assign(timer.int, { prep: 10, work: 20, rest: 10, rounds: 8, sets: 1, restSet: 60, cooldown: 0 }); intChanged(); }}><Zap />Tabata · 20s / 10s × 8</Button>
              </div>
              {#if timer.hiit}<div id="hiitNote" class="text-center text-xs text-muted-foreground">Saved to Cardio (HIIT) when it finishes.</div>{/if}
              <div class="flex gap-2.5"><Stepper label="Prepare" bind:value={timer.int.prep} step={5} min={0} max={120} onchange={intChanged} /><Stepper label="Work" bind:value={timer.int.work} step={5} min={5} max={600} onchange={intChanged} /></div>
              <div class="flex gap-2.5"><Stepper label="Rest" bind:value={timer.int.rest} step={5} min={0} max={600} onchange={intChanged} /><Stepper label="Rounds" bind:value={timer.int.rounds} min={1} max={99} seconds={false} onchange={intChanged} /></div>
              <div class="flex gap-2.5"><Stepper label="Sets" bind:value={timer.int.sets} min={1} max={20} seconds={false} onchange={intChanged} /><Stepper label="Set rest" bind:value={timer.int.restSet} step={5} min={0} max={600} onchange={intChanged} /></div>
              <div class="flex gap-2.5"><Stepper label="Cooldown" bind:value={timer.int.cooldown} step={5} min={0} max={600} onchange={intChanged} /><div class="min-w-0 flex-1 basis-0 border border-transparent px-3"></div></div>
              <div class="flex gap-2">
                <Input id="timerName" placeholder="Name this timer" autocapitalize="words" bind:value={timerName} />
                <Button id="saveTimerGo" variant="outline" onclick={() => { if (timer.saveTimer(timerName)) { timerSel = timerName.trim(); timerName = ''; } }}>Save</Button>
                <Button id="delTimerGo" variant="outline" class="text-destructive" onclick={() => { timer.deleteTimer(timerSel); timerSel = ''; }}>Del</Button>
              </div>
            </div>
          {/if}
        </div>
      {/if}
    </div>

    <div class="mx-auto flex w-full max-w-[560px] gap-3 border-t px-5 pt-3 pb-3">
      <Button id="tReset" variant="outline" class="h-14 basis-[32%] rounded-2xl bg-card text-base font-extrabold uppercase tracking-[.08em]" onclick={() => timer.reset()}>Reset</Button>
      <Button id="tStart" class="h-14 flex-1 rounded-2xl bg-phase text-base font-extrabold uppercase tracking-[.08em] text-primary-foreground hover:bg-phase/90" onclick={() => timer.toggle()}>{startLabel}</Button>
    </div>
    <div class="safe-b flex border-t bg-card">
      {#each modes as [m, label]}
        <button data-mode={m} class={cn('-mt-px flex-1 border-t-2 px-1 py-3.5 text-[11px] font-bold uppercase tracking-[.1em]', timer.mode === m ? 'active border-t-phase text-phase' : 'border-t-transparent text-muted-foreground')}
          onclick={() => timer.setMode(m)}>{label}</button>
      {/each}
    </div>
  </Sheet.Content>
</Sheet.Root>
