<script lang="ts">
  import { P } from '$lib/catalog';
  import { allRecords, type Rec } from '$lib/db';
  import { BW_LOAD, MEASURES, convW, liftExerciseOf, round1, strengthByExercise, todayStr, weightExerciseIds } from '$lib/logic';
  import { latestBwKg } from '$lib/cardio';
  import { app } from '$lib/state.svelte';
  import * as Tabs from '$lib/components/ui/tabs';
  import { Button } from '$lib/components/ui/button';
  import { Label } from '$lib/components/ui/label';
  import { NativeSelect } from '$lib/components/ui/native-select';
  import Plus from '@lucide/svelte/icons/plus';
  import StatBox from './StatBox.svelte';
  import LineChart from './LineChart.svelte';
  import BodyLogger from './BodyLogger.svelte';
  import RecompChart from './RecompChart.svelte';
  import { daysSinceWaist, recompVerdict, weeklyBody } from '$lib/recomp';

  let pane = $state('lift');
  let all = $state<Rec[]>([]);
  let exId = $state(weightExerciseIds()[0]);
  let metric = $state('bw');
  let bodyOpen = $state(false);

  $effect(() => { app.version; allRecords().then((r) => (all = r)); });

  const baseIds = weightExerciseIds();
  const name = (id: string) => P.exercises[id]?.name || id;
  const extraIds = $derived.by(() => {
    const logged = new Set<string>();
    all.forEach((r) => { const id = liftExerciseOf(r); if (id) logged.add(id); });
    return [...logged].filter((id) => !baseIds.includes(id)).sort((a, b) => name(a).localeCompare(name(b)));
  });
  const isBw = $derived(BW_LOAD.has(exId));
  const noBw = $derived(isBw && latestBwKg(all) == null);
  // bodyweight exercises: e1RM uses bodyweight ± assist/added load; sessions with only band sets have no e1RM
  const allLift = $derived(strengthByExercise(all, exId));
  const lift = $derived(isBw ? allLift.filter((d) => d.e1rm > 0) : allLift);
  const lunit = $derived(lift.length ? lift[lift.length - 1].unit : 'kg');
  const best = $derived(lift.reduce((a, d) => Math.max(a, d.e1rm), 0));
  const fmtDelta = (v: number, u: string) => (v >= 0 ? '+' : '') + round1(v) + u;

  const bodyRecs = $derived(all.filter((r) => String(r.key) === 'body').sort((a, b) => (a.date! < b.date! ? -1 : 1)));
  const bunit = $derived(metric === 'bw' ? (bodyRecs.length ? bodyRecs[bodyRecs.length - 1].bwUnit || app.bwUnit : app.bwUnit) : MEASURES.find((m) => m.k === metric)!.unit);
  const wunit = $derived(bodyRecs.length ? bodyRecs[bodyRecs.length - 1].bwUnit || app.bwUnit : app.bwUnit);
  const weeks = $derived(weeklyBody(all, wunit).slice(-16));
  const verdict = $derived(recompVerdict(weeks, wunit));
  const waistAge = $derived(daysSinceWaist(all, todayStr()));
  const bseries = $derived(bodyRecs.filter((r) => (r.m || {})[metric] != null).map((r) => ({ date: r.date!, y: metric === 'bw' ? convW(r.m[metric], r.bwUnit || 'kg', bunit) : r.m[metric] })));
</script>

<div id="dash" class="px-[18px] pt-1.5">
  <h1 class="px-0.5 pt-1.5 pb-3 text-[22px] font-extrabold tracking-tight">Progress</h1>
  <Tabs.Root bind:value={pane} class="gap-0">
    <Tabs.List class="mb-4">
      <Tabs.Trigger value="lift" class="d-tab" data-d="lift">Lifts</Tabs.Trigger>
      <Tabs.Trigger value="body" class="d-tab" data-d="body">Body</Tabs.Trigger>
    </Tabs.List>
    <Tabs.Content value="lift" id="paneLift">
      <Label class="mb-1.5 block">Exercise</Label>
      <NativeSelect id="exSelect" class="mb-3.5" bind:value={exId}>
        {#each baseIds as id}<option value={id}>{name(id)}</option>{/each}
        {#if extraIds.length}<optgroup label="Extras">{#each extraIds as id}<option value={id}>{name(id)}</option>{/each}</optgroup>{/if}
      </NativeSelect>
      <div id="liftStats" class="mb-4 flex flex-wrap gap-2.5">
        <StatBox value={lift.length ? round1(lift[lift.length - 1].e1rm) + lunit : '—'} label="Current e1RM" />
        <StatBox value={best ? round1(best) + lunit : '—'} label="Best e1RM" />
        <StatBox value={lift.length > 1 ? fmtDelta(lift[lift.length - 1].e1rm - lift[0].e1rm, lunit) : '—'} label="Change" />
      </div>
      <div class="mb-1.5 text-[11px] font-bold uppercase tracking-[.1em] text-muted-foreground">Estimated 1RM{isBw ? ' (bodyweight ± load)' : ''}</div>
      {#if noBw}
        <div id="bwHint" class="mb-4 rounded-md border px-3 py-2 text-[13px] text-dim">Log your bodyweight in Body to see estimated strength for this exercise.</div>
      {:else}
        <LineChart series={lift.map((d) => ({ date: d.date, y: d.e1rm }))} unit={lunit} />
      {/if}
      {#if isBw}
        <div class="mb-1.5 text-[11px] font-bold uppercase tracking-[.1em] text-muted-foreground">Total reps per session</div>
        <LineChart series={allLift.map((d) => ({ date: d.date, y: d.reps }))} unit=" reps" />
      {:else}
        <div class="mb-1.5 text-[11px] font-bold uppercase tracking-[.1em] text-muted-foreground">Volume per session</div>
        <LineChart series={lift.map((d) => ({ date: d.date, y: d.vol }))} unit={lunit} />
      {/if}
    </Tabs.Content>
    <Tabs.Content value="body" id="paneBody">
      <Button id="bodyLogBtn" size="lg" class="mb-3.5 w-full" onclick={() => (bodyOpen = !bodyOpen)}><Plus />Log body today</Button>
      {#if bodyOpen}<BodyLogger />{/if}
      <div class="mb-1.5 text-[11px] font-bold uppercase tracking-[.1em] text-muted-foreground">Recomp · weight vs waist</div>
      {#if waistAge == null || waistAge >= 7}
        <div id="waistDue" class="mb-2.5 rounded-md border border-warning/30 px-3 py-2 text-[13px] text-warning">{waistAge == null ? 'Measure your waist once a week (at the navel, morning).' : `Waist last measured ${waistAge} days ago: measure it this week.`}</div>
      {/if}
      {#if verdict}
        <div id="recompVerdict" data-code={verdict.code} class="mb-2.5 rounded-md border px-3 py-2 text-[13px] {verdict.code === 'recomp' || verdict.code === 'cut' ? 'border-success/30 text-success' : verdict.code === 'gain' || verdict.code === 'mixed' ? 'border-warning/30 text-warning' : 'text-muted-foreground'}">
          {verdict.text}
          <span class="tabular block text-[11px] text-muted-foreground">{verdict.weeks} wk · weight {fmtDelta(verdict.dBw, wunit)} · waist {fmtDelta(verdict.dWaist, 'cm')}</span>
        </div>
      {/if}
      <RecompChart {weeks} unit={wunit} />
      <Label class="mb-1.5 block">Metric</Label>
      <NativeSelect id="bodySelect" class="mb-3.5" bind:value={metric}>
        {#each MEASURES as m}<option value={m.k}>{m.label}</option>{/each}
      </NativeSelect>
      <div id="bodyStats" class="mb-4 flex flex-wrap gap-2.5">
        <StatBox value={bseries.length ? round1(bseries[bseries.length - 1].y) + bunit : '—'} label="Latest" />
        <StatBox value={bseries.length > 1 ? fmtDelta(bseries[bseries.length - 1].y - bseries[0].y, bunit) : '—'} label="Change" />
        <StatBox value={bseries.length} label="Entries" />
      </div>
      <LineChart series={bseries} unit={bunit} />
    </Tabs.Content>
  </Tabs.Root>
</div>
