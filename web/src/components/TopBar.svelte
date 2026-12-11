<script lang="ts">
  import { P } from '$lib/catalog';
  import { app } from '$lib/state.svelte';
  import { timer } from '$lib/timer.svelte';
  import { Button } from '$lib/components/ui/button';
  import ChartLine from '@lucide/svelte/icons/chart-line';
  import CalendarCheck from '@lucide/svelte/icons/calendar-check';
  import Settings from '@lucide/svelte/icons/settings';
  import { cn } from '$lib/utils';
  let { onDash, onHabit, onSettings }: { onDash: () => void; onHabit: () => void; onSettings: () => void } = $props();
  const ph = $derived(P.phases[app.phaseId]);
</script>

<div class="flex items-center justify-between px-[18px] pt-3 pb-2">
  <div id="progTitle" class="text-[15px] font-extrabold tracking-[.02em]">
    Recomp <b class="text-primary">4·D</b>
    <small class="mt-px block text-[11px] font-semibold uppercase tracking-[.06em] text-muted-foreground">{ph.name}{ph.deloadWeek ? ' · deload wk' + ph.deloadWeek : ''}</small>
  </div>
  <div class="flex items-center gap-2">
    <Button id="dashBtn" variant="outline" size="icon" class="rounded-full bg-card" onclick={onDash} aria-label="Dashboard"><ChartLine /></Button>
    <Button id="habitBtn" variant="outline" size="icon" class="rounded-full bg-card" onclick={onHabit} aria-label="Adherence"><CalendarCheck /></Button>
    <Button id="gearBtn" variant="outline" size="icon" class="rounded-full bg-card" onclick={onSettings} aria-label="Settings"><Settings /></Button>
    <div id="wakeBadge" class={cn('wake flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] uppercase tracking-[.1em]', timer.wakeOn ? 'on border-success/30 text-success' : 'text-dim')}>
      <span class={cn('size-1.5 rounded-full', timer.wakeOn ? 'bg-success shadow-[0_0_8px_var(--success)]' : 'bg-dim')}></span>Screen
    </div>
  </div>
</div>

<div id="phases" class="flex gap-2 px-[18px] pt-1 pb-2.5">
  {#each Object.values(P.phases) as p (p.code)}
    {@const sel = p.code === app.phaseId}
    <button
      class={cn('phase flex-1 rounded-lg border px-1 py-2 text-center', sel ? (p.deloadWeek ? 'sel border-transparent bg-warning text-primary-foreground' : 'sel border-transparent bg-primary text-primary-foreground') : 'bg-card')}
      onclick={() => (app.phaseId = p.code)}>
      <b class="block text-sm font-extrabold">{p.code}</b>
      <small class={cn('mt-0.5 block text-[9px] uppercase tracking-[.08em]', sel ? 'text-primary-foreground/70' : 'text-muted-foreground')}>{p.name}</small>
    </button>
  {/each}
</div>

<div id="tabs" class="sticky top-0 z-10 flex gap-1.5 bg-background px-[18px] pb-2.5">
  {#each Object.entries(P.sessions) as [sid, s] (sid)}
    {@const sel = sid === app.sessionId}
    <button
      class={cn('tab min-w-0 flex-1 rounded-t-lg border border-b-2 px-0.5 pt-2 pb-2.5 text-center', sel ? 'sel border-b-primary bg-secondary text-primary' : 'border-b-transparent bg-card')}
      onclick={() => (app.sessionId = sid)}>
      <b class="block text-base font-extrabold">{sid}</b>
      <small class="mt-px block truncate text-[9px] uppercase tracking-[.06em] text-muted-foreground">{s.title}</small>
    </button>
  {/each}
</div>
