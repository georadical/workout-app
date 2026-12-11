<script lang="ts">
  import { P } from '$lib/catalog';
  import { allRecords, type Rec } from '$lib/db';
  import { MEASURES, convW, round1, strengthByExercise, weightExerciseIds } from '$lib/logic';
  import { app } from '$lib/state.svelte';
  import * as Tabs from '$lib/components/ui/tabs';
  import { Button } from '$lib/components/ui/button';
  import { Label } from '$lib/components/ui/label';
  import { NativeSelect } from '$lib/components/ui/native-select';
  import Plus from '@lucide/svelte/icons/plus';
  import FullScreen from './FullScreen.svelte';
  import StatBox from './StatBox.svelte';
  import LineChart from './LineChart.svelte';
  import BodyLogger from './BodyLogger.svelte';

  let { open = $bindable(false) }: { open?: boolean } = $props();
  let pane = $state('lift');
  let all = $state<Rec[]>([]);
  let exId = $state(weightExerciseIds()[0]);
  let metric = $state('bw');
  let bodyOpen = $state(false);

  $effect(() => { if (!open) return; app.version; allRecords().then((r) => (all = r)); });

  const baseIds = weightExerciseIds();
  const name = (id: string) => P.exercises[id]?.name || id;
  const extraIds = $derived.by(() => {
    const logged = new Set<string>();
    all.forEach((r) => { if (r.type === 'weight' && !String(r.key).startsWith('cardio:')) logged.add(String(r.key).split(':').slice(-1)[0]); });
    return [...logged].filter((id) => !baseIds.includes(id)).sort((a, b) => name(a).localeCompare(name(b)));
  });
  const lift = $derived(strengthByExercise(all, exId));
  const lunit = $derived(lift.length ? lift[lift.length - 1].unit : 'kg');
  const best = $derived(lift.reduce((a, d) => Math.max(a, d.e1rm), 0));
  const fmtDelta = (v: number, u: string) => (v >= 0 ? '+' : '') + round1(v) + u;

  const bodyRecs = $derived(all.filter((r) => String(r.key) === 'body').sort((a, b) => (a.date! < b.date! ? -1 : 1)));
  const bunit = $derived(metric === 'bw' ? (bodyRecs.length ? bodyRecs[bodyRecs.length - 1].bwUnit || app.bwUnit : app.bwUnit) : MEASURES.find((m) => m.k === metric)!.unit);
  const bseries = $derived(bodyRecs.filter((r) => (r.m || {})[metric] != null).map((r) => ({ date: r.date!, y: metric === 'bw' ? convW(r.m[metric], r.bwUnit || 'kg', bunit) : r.m[metric] })));
</script>

<FullScreen bind:open title="Dashboard" id="dash">
  <Tabs.Root bind:value={pane} class="gap-0">
    <Tabs.List class="mb-4">
      <Tabs.Trigger value="lift" class="d-tab" data-d="lift">Lifts</Tabs.Trigger>
      <Tabs.Trigger value="body" class="d-tab" data-d="body">Body</Tabs.Trigger>
    </Tabs.List>
    <Tabs.Content value="lift" id="paneLift">
      <Label class="mb-1.5 block">Exercise</Label>
      <NativeSelect id="exSelect" class="mb-3.5" bind:value={exId}>
        {#each baseIds as id}<option value={id}>{name(id)}</option>{/each}
        {#if extraIds.length}<optgroup label="Swaps & extras">{#each extraIds as id}<option value={id}>{name(id)}</option>{/each}</optgroup>{/if}
      </NativeSelect>
      <div id="liftStats" class="mb-4 flex flex-wrap gap-2.5">
        <StatBox value={lift.length ? round1(lift[lift.length - 1].e1rm) + lunit : '—'} label="Current e1RM" />
        <StatBox value={best ? round1(best) + lunit : '—'} label="Best e1RM" />
        <StatBox value={lift.length > 1 ? fmtDelta(lift[lift.length - 1].e1rm - lift[0].e1rm, lunit) : '—'} label="Change" />
      </div>
      <div class="mb-1.5 text-[11px] font-bold uppercase tracking-[.1em] text-muted-foreground">Estimated 1RM</div>
      <LineChart series={lift.map((d) => ({ date: d.date, y: d.e1rm }))} unit={lunit} />
      <div class="mb-1.5 text-[11px] font-bold uppercase tracking-[.1em] text-muted-foreground">Volume per session</div>
      <LineChart series={lift.map((d) => ({ date: d.date, y: d.vol }))} unit={lunit} />
    </Tabs.Content>
    <Tabs.Content value="body" id="paneBody">
      <Button id="bodyLogBtn" size="lg" class="mb-3.5 w-full" onclick={() => (bodyOpen = !bodyOpen)}><Plus />Log body today</Button>
      {#if bodyOpen}<BodyLogger />{/if}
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
</FullScreen>
