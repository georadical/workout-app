<script lang="ts">
  import { P } from '$lib/catalog';
  import { app } from '$lib/state.svelte';
  import { timer } from '$lib/timer.svelte';
  import { Button } from '$lib/components/ui/button';
  import Settings from '@lucide/svelte/icons/settings';
  import { cn } from '$lib/utils';
  let { onSettings }: { onSettings: () => void } = $props();
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import CalendarDays from '@lucide/svelte/icons/calendar-days';
  import { localDS, todayStr } from '$lib/logic';
  const ph = $derived(P.phases[app.phaseId]);
  const today = $derived((app.version, todayStr()));
  function shift(n: number) { const d = new Date(app.date + 'T12:00'); d.setDate(d.getDate() + n); const ds = localDS(d); if (ds <= todayStr()) app.setDate(ds); }
  const dateLabel = $derived.by(() => {
    const d = new Date(app.date + 'T12:00');
    const txt = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    const y = new Date(); y.setDate(y.getDate() - 1);
    return app.date === today ? `Today · ${txt}` : app.date === localDS(y) ? `Yesterday · ${txt}` : txt;
  });
</script>

<div class="flex items-center justify-between px-[18px] pt-3 pb-2">
  <div id="progTitle" class="text-[15px] font-extrabold tracking-[.02em]">
    Recomp <b class="text-primary">4·D</b>
    <small class="mt-px block text-[11px] font-semibold uppercase tracking-[.06em] text-muted-foreground">{ph.name}{ph.deloadWeek ? ' · deload wk' + ph.deloadWeek : ''}</small>
  </div>
  <div class="flex items-center gap-2">
    <Button id="gearBtn" variant="outline" size="icon" class="rounded-full bg-card" onclick={onSettings} aria-label="Settings"><Settings /></Button>
    <div id="wakeBadge" class={cn('wake flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] uppercase tracking-[.1em]', timer.wakeOn ? 'on border-success/30 text-success' : 'text-dim')}>
      <span class={cn('size-1.5 rounded-full', timer.wakeOn ? 'bg-success shadow-[0_0_8px_var(--success)]' : 'bg-dim')}></span>Screen
    </div>
  </div>
</div>

{#if app.tab === 'strength'}
<div id="dateBar" class="flex items-center gap-2 px-[18px] pt-1 pb-2.5">
  <Button variant="outline" size="icon" class="h-11 w-11 shrink-0 bg-card" onclick={() => shift(-1)} aria-label="Previous day"><ChevronLeft /></Button>
  <label class={cn('relative flex h-11 flex-1 items-center justify-center gap-2 rounded-md border bg-card text-sm font-bold', app.date !== today && 'border-warning/50 text-warning')}>
    <CalendarDays class="size-4" /><span id="dateLabel">{dateLabel}</span>
    <input id="dateSel" type="date" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" value={app.date} max={today}
      onchange={(e) => { const v = e.currentTarget.value; if (v && v <= todayStr()) app.setDate(v); }} aria-label="Training date" />
  </label>
  <Button variant="outline" size="icon" class="h-11 w-11 shrink-0 bg-card" disabled={app.date >= today} onclick={() => shift(1)} aria-label="Next day"><ChevronRight /></Button>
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
{/if}
