<script lang="ts">
  import { allRecords } from '$lib/db';
  import { computeCardioDay, computeDayPct, localDS, type CardioDay, type DayPct } from '$lib/logic';
  import { app } from '$lib/state.svelte';
  import * as Tabs from '$lib/components/ui/tabs';
  import FullScreen from './FullScreen.svelte';
  import StatBox from './StatBox.svelte';

  let { open = $bindable(false) }: { open?: boolean } = $props();
  let view = $state('str');
  let dayPct = $state<DayPct>({});
  let cardio = $state<CardioDay>({});
  let detail = $state('Tap a square for the day’s detail.');

  $effect(() => {
    if (!open) return;
    app.version;
    allRecords().then((all) => { dayPct = computeDayPct(all); cardio = computeCardioDay(all); });
  });
  $effect(() => { view; detail = 'Tap a square for the day’s detail.'; });

  const STR = ['var(--secondary)', 'rgba(59,201,219,.28)', 'rgba(59,201,219,.55)', 'rgba(59,201,219,.8)', 'var(--primary)'];
  const CAR = ['var(--secondary)', 'rgba(255,176,32,.5)', 'rgba(255,176,32,.66)', 'rgba(255,176,32,.82)', 'var(--warning)'];
  const pctColor = (p: number) => (p <= 0 ? STR[0] : p < 0.34 ? STR[1] : p < 0.67 ? STR[2] : p < 1 ? STR[3] : STR[4]);
  const cardioColor = (i?: { min: number }) => { if (!i) return CAR[0]; const m = i.min || 0; return m <= 0 ? 'rgba(255,176,32,.42)' : m < 12 ? CAR[1] : m < 20 ? CAR[2] : m < 30 ? CAR[3] : CAR[4]; };

  const weeks = $derived.by(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const dow = (today.getDay() + 6) % 7;
    const cur = new Date(today); cur.setDate(cur.getDate() - dow - 15 * 7);
    const cols: { ds: string; future: boolean }[][] = [];
    for (let w = 0; w < 16; w++) { const col = []; for (let d = 0; d < 7; d++) { col.push({ ds: localDS(cur), future: cur > today }); cur.setDate(cur.getDate() + 1); } cols.push(col); }
    return cols;
  });
  function lastDays(n: number) { const t = new Date(); t.setHours(0, 0, 0, 0); return Array.from({ length: n }, (_, i) => { const x = new Date(t); x.setDate(x.getDate() - i); return localDS(x); }); }
  function streak(has: (ds: string) => boolean) { let s = 0; const d = new Date(); d.setHours(0, 0, 0, 0); while (has(localDS(d))) { s++; d.setDate(d.getDate() - 1); } return s; }

  const stats = $derived.by(() => {
    if (view === 'cardio') {
      let wk = 0, mins = 0; lastDays(7).forEach((k) => { if (cardio[k]) { wk++; mins += cardio[k].min || 0; } });
      return { a: streak((ds) => !!cardio[ds]), b: wk, c: mins ? mins + 'm' : '—', la: 'Day streak', lb: 'Cardio · 7d', lc: 'Min · 7d' };
    }
    const active = Object.keys(dayPct).filter((k) => dayPct[k].pct > 0);
    const avg = active.length ? Math.round((active.reduce((a, k) => a + dayPct[k].pct, 0) / active.length) * 100) : 0;
    return { a: streak((ds) => (dayPct[ds]?.pct || 0) > 0), b: lastDays(7).filter((k) => (dayPct[k]?.pct || 0) > 0).length, c: active.length ? avg + '%' : '—', la: 'Day streak', lb: 'Sessions · 7d', lc: 'Avg plan done' };
  });
  function cellColor(ds: string) { return view === 'cardio' ? cardioColor(cardio[ds]) : pctColor(dayPct[ds]?.pct || 0); }
  function showDetail(ds: string) {
    if (view === 'cardio') { const i = cardio[ds]; detail = i ? `${ds} · ${i.min || 0} min` : `${ds} · no cardio logged`; }
    else { const i = dayPct[ds]; detail = i ? `${ds} · ${i.detail} · ${Math.round(i.pct * 100)}% of plan` : `${ds} · no training logged`; }
  }
</script>

<FullScreen bind:open title="Adherence" id="habit">
  <Tabs.Root bind:value={view} class="gap-0">
    <Tabs.List class="mb-4">
      <Tabs.Trigger value="str" class="h-tab" data-v="str">Strength</Tabs.Trigger>
      <Tabs.Trigger value="cardio" class="h-tab" data-v="cardio">Cardio</Tabs.Trigger>
    </Tabs.List>
  </Tabs.Root>
  <div class="mb-4.5 flex gap-2.5">
    <StatBox id="stStreak" labelId="lblStreak" value={stats.a} label={stats.la} />
    <StatBox id="stWeek" labelId="lblWk" value={stats.b} label={stats.lb} />
    <StatBox id="stAvg" labelId="lblAvg" value={stats.c} label={stats.lc} />
  </div>
  <div class="overflow-x-auto pb-1.5">
    <div id="hGrid" class="flex min-w-min gap-[3px]">
      {#each weeks as col}
        <div class="flex flex-col gap-[3px]">
          {#each col as c (c.ds)}
            {#if c.future}<div class="size-3.5 rounded-[3px]"></div>
            {:else}<button class="h-cell size-3.5 rounded-[3px]" style:background={cellColor(c.ds)} aria-label={c.ds} onclick={() => showDetail(c.ds)}></button>{/if}
          {/each}
        </div>
      {/each}
    </div>
  </div>
  <div class="mt-3.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
    <span>Less</span>{#each view === 'cardio' ? CAR : STR as c}<span class="size-3 rounded-[3px]" style:background={c}></span>{/each}<span>More</span>
  </div>
  <div id="hDetail" class="tabular mt-3.5 min-h-5 text-[13px] text-muted-foreground">{detail}</div>
  <p class="mt-4 text-[11px] leading-snug text-dim">Read-only. Each square = % of that day’s prescribed exercises you logged (auto-derived from your saved sets). Empty saves aren’t counted.</p>
</FullScreen>
