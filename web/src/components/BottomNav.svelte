<script lang="ts">
  import { app } from '$lib/state.svelte';
  import { cn } from '$lib/utils';
  import Dumbbell from '@lucide/svelte/icons/dumbbell';
  import HeartPulse from '@lucide/svelte/icons/heart-pulse';
  import CalendarCheck from '@lucide/svelte/icons/calendar-check';
  import ChartLine from '@lucide/svelte/icons/chart-line';
  const TABS = [
    { id: 'strength', label: 'Strength', icon: Dumbbell },
    { id: 'cardio', label: 'Cardio', icon: HeartPulse },
    { id: 'habits', label: 'Habits', icon: CalendarCheck },
    { id: 'progress', label: 'Progress', icon: ChartLine },
  ] as const;
  function go(id: typeof app.tab) { app.tab = id; window.scrollTo(0, 0); }
</script>

<nav id="bottomNav" class="safe-b fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 backdrop-blur">
  <div class="mx-auto flex max-w-[560px]">
    {#each TABS as t (t.id)}
      {@const sel = app.tab === t.id}
      <button
        class={cn('nav-tab flex flex-1 flex-col items-center gap-0.5 pt-2 pb-1.5 text-[10px] font-bold uppercase tracking-[.08em]', sel ? 'sel text-primary' : 'text-muted-foreground')}
        data-tab={t.id} aria-current={sel ? 'page' : undefined} onclick={() => go(t.id)}>
        <t.icon class="size-5" />{t.label}
      </button>
    {/each}
  </div>
</nav>
