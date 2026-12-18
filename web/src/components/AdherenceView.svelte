<script lang="ts">
  import { allRecords } from '$lib/db';
  import { computeCardioDay, computeDayPct, localDS, type CardioDay, type DayPct } from '$lib/logic';
  import { app } from '$lib/state.svelte';
  import { latestBwKg } from '$lib/cardio';
  import { PROTEIN_GOAL_ID, proteinByDay, proteinId, suggestGoal } from '$lib/recomp';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import SaveButton from './SaveButton.svelte';
  import * as Tabs from '$lib/components/ui/tabs';
  import StatBox from './StatBox.svelte';
  import { Button } from '$lib/components/ui/button';
  import { cn } from '$lib/utils';
  import { mealsOn, totals } from '$lib/nutrition';
  import type { Rec } from '$lib/db';

  let view = $state('str');
  let dayPct = $state<DayPct>({});
  let cardio = $state<CardioDay>({});
  let detail = $state('Tap a square for the day’s detail.');
  let protein = $state<Record<string, number>>({});
  let goal = $state(140);
  let gIn = $state('');
  let goalIn = $state('');
  let meals = $state<Rec[]>([]);

  $effect(() => {
    app.version;
    allRecords().then((all) => {
      dayPct = computeDayPct(all); cardio = computeCardioDay(all); protein = proteinByDay(all);
      const g = all.find((r) => r.id === PROTEIN_GOAL_ID)?.goal;
      goal = g ? +g : suggestGoal(latestBwKg(all));
      meals = mealsOn(all, today);
    });
  });
  $effect(() => { view; detail = 'Tap a square for the day’s detail.'; });

  const STR = ['var(--secondary)', 'rgba(59,201,219,.28)', 'rgba(59,201,219,.55)', 'rgba(59,201,219,.8)', 'var(--primary)'];
  const CAR = ['var(--secondary)', 'rgba(255,176,32,.5)', 'rgba(255,176,32,.66)', 'rgba(255,176,32,.82)', 'var(--warning)'];
  const pctColor = (p: number) => (p <= 0 ? STR[0] : p < 0.34 ? STR[1] : p < 0.67 ? STR[2] : p < 1 ? STR[3] : STR[4]);
  const PRO = ['var(--secondary)', 'rgba(124,227,139,.3)', 'rgba(124,227,139,.55)', 'var(--success)'];
  const proteinColor = (g?: number) => (!g ? PRO[0] : g >= goal ? PRO[3] : g >= goal * 0.75 ? PRO[2] : PRO[1]);
  const today = localDS(new Date());
  async function saveProtein() {
    const v = gIn, g = +String(v).trim(); if (!String(v).trim() || !(g >= 0)) return false;
    await app.save({ id: proteinId(today), key: 'protein', date: today, g: Math.round(g), ts: Date.now() });
    if (gIn === v) gIn = ''; // don't wipe a value typed while saving
    return true;
  }
  async function saveGoal() {
    const v = goalIn, g = +String(v).trim(); if (!(g > 0)) return false;
    await app.save({ id: PROTEIN_GOAL_ID, key: PROTEIN_GOAL_ID, goal: Math.round(g), ts: Date.now() });
    if (goalIn === v) goalIn = '';
    return true;
  }
  async function removeMeal(m: Rec) {
    const now = Date.now();
    await app.save({ ...m, deleted: true, ts: now, updatedAt: now });
  }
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
    if (view === 'protein') {
      const d7 = lastDays(7).filter((k) => protein[k] != null);
      const avg = d7.length ? Math.round(d7.reduce((a, k) => a + protein[k], 0) / d7.length) : 0;
      // today not logged yet doesn't break the streak
      const met = (ds: string) => (protein[ds] ?? 0) >= goal;
      let s = 0; const d = new Date(); d.setHours(0, 0, 0, 0);
      if (protein[today] == null) d.setDate(d.getDate() - 1);
      while (met(localDS(d))) { s++; d.setDate(d.getDate() - 1); }
      return { a: s, b: lastDays(7).filter(met).length, c: avg ? avg + 'g' : '—', la: 'Goal streak', lb: 'Goal met · 7d', lc: 'Avg g · 7d' };
    }
    if (view === 'cardio') {
      let wk = 0, mins = 0; lastDays(7).forEach((k) => { if (cardio[k]) { wk++; mins += cardio[k].min || 0; } });
      return { a: streak((ds) => !!cardio[ds]), b: wk, c: mins ? mins + 'm' : '—', la: 'Day streak', lb: 'Cardio · 7d', lc: 'Min · 7d' };
    }
    const active = Object.keys(dayPct).filter((k) => dayPct[k].pct > 0);
    const avg = active.length ? Math.round((active.reduce((a, k) => a + dayPct[k].pct, 0) / active.length) * 100) : 0;
    return { a: streak((ds) => (dayPct[ds]?.pct || 0) > 0), b: lastDays(7).filter((k) => (dayPct[k]?.pct || 0) > 0).length, c: active.length ? avg + '%' : '—', la: 'Day streak', lb: 'Sessions · 7d', lc: 'Avg plan done' };
  });
  function cellColor(ds: string) { return view === 'cardio' ? cardioColor(cardio[ds]) : view === 'protein' ? proteinColor(protein[ds]) : pctColor(dayPct[ds]?.pct || 0); }
  function showDetail(ds: string) {
    if (view === 'protein') { const g = protein[ds]; detail = g != null ? `${ds} · ${g} g of ${goal} g${g >= goal ? ' ✓' : ''}` : `${ds} · no protein logged`; return; }
    if (view === 'cardio') { const i = cardio[ds]; detail = i ? `${ds} · ${i.min || 0} min${i.kcal ? ` · ${i.kcal} kcal` : ''}` : `${ds} · no cardio logged`; }
    else { const i = dayPct[ds]; detail = i ? `${ds} · ${i.detail} · ${Math.round(i.pct * 100)}% of plan` : `${ds} · no training logged`; }
  }
</script>

<div id="habit" class="px-[18px] pt-1.5">
  <h1 class="px-0.5 pt-1.5 pb-3 text-[22px] font-extrabold tracking-tight">Habits</h1>
  <Tabs.Root bind:value={view} class="gap-0">
    <Tabs.List class="mb-4">
      <Tabs.Trigger value="str" class="h-tab" data-v="str">Strength</Tabs.Trigger>
      <Tabs.Trigger value="cardio" class="h-tab" data-v="cardio">Cardio</Tabs.Trigger>
      <Tabs.Trigger value="protein" class="h-tab" data-v="protein">Nutrition</Tabs.Trigger>
    </Tabs.List>
  </Tabs.Root>
  {#if view === 'protein'}
    {@const tg = protein[today]}
    <div id="proteinLog" class="mb-4 rounded-xl border bg-card p-3.5">
      <div class="mb-2.5 flex items-baseline justify-between gap-2">
        <span class="text-[11px] font-bold uppercase tracking-[.1em] text-muted-foreground">Today</span>
        <span id="proteinToday" class={cn('tabular text-sm font-bold', tg != null && tg >= goal ? 'text-success' : 'text-foreground')} data-met={tg != null && tg >= goal}>{tg ?? 0} / {goal} g{tg != null && tg >= goal ? ' ✓' : ''}</span>
      </div>
      {#if meals.length}
        {@const t = totals(meals)}
        <div id="mealTotals" class="tabular mb-2 grid grid-cols-4 gap-1.5 text-center">
          {#each [['kcal', t.kcal, ''], ['Protein', t.p, 'g'], ['Carbs', t.c, 'g'], ['Fat', t.f, 'g']] as [l, v, u]}
            <div class="rounded-lg bg-secondary px-1 py-1.5"><div class="text-sm font-bold">{v}{u}</div><div class="text-[10px] uppercase tracking-wide text-muted-foreground">{l}</div></div>
          {/each}
        </div>
        <ul id="mealList" class="mb-1 divide-y divide-border text-[13px]">
          {#each meals as m (m.id)}
            <li class="meal flex items-center gap-2 py-1.5">
              <span class="min-w-0 flex-1 truncate">{m.name || 'Meal'}</span>
              <span class="tabular shrink-0 text-muted-foreground">{Math.round(m.kcal || 0)} kcal · {Math.round(m.p || 0)}P {Math.round(m.c || 0)}C {Math.round(m.f || 0)}F</span>
              <button class="meal-del shrink-0 px-1 text-dim" aria-label="Remove {m.name || 'meal'}" onclick={() => removeMeal(m)}>×</button>
            </li>
          {/each}
        </ul>
        <p class="text-[11px] text-dim">Protein today is the sum of these meals.</p>
      {:else}
      <div class="mb-2 flex items-center gap-2">
        <Label class="w-[90px] shrink-0">Total today</Label>
        <Input id="proteinIn" class="flex-1 text-center" type="number" inputmode="numeric" placeholder={tg != null ? String(tg) : 'g'} bind:value={gIn} />
        <span class="w-7 shrink-0 text-[11px] uppercase text-dim">g</span>
      </div>
      <SaveButton id="proteinSave" label="Save protein" onsave={saveProtein} />
      {/if}
      <div class="mt-3 flex items-center gap-2">
        <Label class="w-[90px] shrink-0">Daily goal</Label>
        <Input id="proteinGoalIn" class="flex-1 text-center" type="number" inputmode="numeric" placeholder={String(goal)} bind:value={goalIn} />
        <Button id="proteinGoalSave" variant="outline" class="h-9 shrink-0 px-3 text-xs" onclick={saveGoal}>Set</Button>
      </div>
    </div>
  {/if}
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
    <span>Less</span>{#each view === 'cardio' ? CAR : view === 'protein' ? PRO : STR as c}<span class="size-3 rounded-[3px]" style:background={c}></span>{/each}<span>More</span>
  </div>
  <div id="hDetail" class="tabular mt-3.5 min-h-5 text-[13px] text-muted-foreground">{detail}</div>
  {#if view === 'protein'}
  <p class="mt-4 text-[11px] leading-snug text-dim">Green = protein goal met. Default goal is 1.8 g per kg of bodyweight until you set one. Meals are logged by Claude (connector tool log_meal); on days with meals, protein is their sum.</p>
  {:else}
  <p class="mt-4 text-[11px] leading-snug text-dim">Read-only. Each square = % of that day’s prescribed exercises you logged (auto-derived from your saved sets). Empty saves aren’t counted.</p>
  {/if}
</div>
