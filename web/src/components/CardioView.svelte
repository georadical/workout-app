<script lang="ts">
  // Standalone cardio tab: pick the modality first, the form adapts to it,
  // calories are estimated live from the inputs + bodyweight.
  import { P } from '$lib/catalog';
  import { allRecords, type Rec } from '$lib/db';
  import { BIKE_EFFORT, CARDIO_KEY, MODALITIES, estimateKcal, latestBwKg, modality, newCardioId, type FieldKey } from '$lib/cardio';
  import { convW, localDS, round1, todayStr } from '$lib/logic';
  import { app } from '$lib/state.svelte';
  import * as Card from '$lib/components/ui/card';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { NativeSelect } from '$lib/components/ui/native-select';
  import SaveButton from './SaveButton.svelte';
  import StatBox from './StatBox.svelte';

  let all = $state<Rec[]>([]);
  let modId = $state('');
  let f = $state<Record<string, string>>({});
  let bw = $state('');

  $effect(() => { app.version; allRecords().then((r) => (all = r)); });

  const mod = $derived(modality(modId));
  const bwKgSaved = $derived(latestBwKg(all));
  const bwKg = $derived.by(() => {
    const s = String(bw ?? '').trim();
    if (s !== '' && !isNaN(+s) && +s > 0) return convW(+s, app.bwUnit, 'kg');
    return bwKgSaved;
  });
  const nums = $derived.by(() => {
    const o: Partial<Record<FieldKey, number>> = {};
    mod?.fields.forEach(({ k }) => { const s = String(f[k] ?? '').trim(); if (s !== '' && !isNaN(+s)) o[k] = +s; });
    return o;
  });
  const est = $derived(mod ? estimateKcal(mod.id, nums, bwKg) : null);

  // Choosing a modality clears the form so fields from another modality never leak in.
  function pick(id: string) { modId = id; f = id === 'bike' ? { intensity: '2' } : {}; }

  async function save() {
    if (!mod || !nums.min) return false;
    const { kcalDevice, ...fields } = nums;
    const ts = Date.now();
    const kcalEst = est != null ? Math.round(est) : null;
    const rec: Rec = {
      id: newCardioId(), key: CARDIO_KEY, kind: 'cardio', date: todayStr(), ts, updatedAt: ts,
      modality: mod.id, fields, bwKg: bwKg != null ? round1(bwKg) : null,
      kcal: kcalDevice != null ? Math.round(kcalDevice) : kcalEst, kcalEst, kcalSrc: kcalDevice != null ? 'device' : 'est',
    };
    await app.save(rec);
    f = mod.id === 'bike' ? { intensity: '2' } : {};
    return true;
  }

  const plan = $derived(P.sessions[app.sessionId]?.cardio);
  const logs = $derived(all.filter((r) => r.kind === 'cardio' && String(r.key).startsWith('cardio:')).sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0)));
  const week = $derived.by(() => {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 6);
    const from = localDS(d);
    const w = logs.filter((r) => r.date! >= from);
    return { n: w.length, min: w.reduce((a, r) => a + (r.fields?.min || 0), 0), kcal: w.reduce((a, r) => a + (r.kcal || 0), 0) };
  });
  const modName = (r: Rec) => modality(r.modality)?.name || r.fields?.modality || 'Cardio';
  function summary(r: Rec) {
    const x = r.fields || {}; const b: string[] = [];
    if (x.min != null) b.push(x.min + ' min');
    if (x.km != null) b.push(x.km + ' km');
    if (x.reps != null) b.push(x.reps + ' reps');
    if (x.incline != null) b.push(x.incline + '%');
    if (x.watts != null) b.push(x.watts + ' W');
    if (x.peakHr != null) b.push('peak ' + x.peakHr);
    return b.join(' · ');
  }
</script>

<div id="cardioView" class="px-[18px] pt-1.5">
  <div class="px-0.5 pt-1.5 pb-3">
    <h1 class="text-[22px] font-extrabold tracking-tight">Cardio</h1>
    {#if plan}<p class="mt-0.5 text-[13px] text-muted-foreground">Plan {app.sessionId}: {plan.protocol}</p>{/if}
  </div>

  <div class="mb-4 flex gap-2.5">
    <StatBox id="cWkN" value={week.n} label="Sessions · 7d" />
    <StatBox id="cWkMin" value={week.min ? round1(week.min) + 'm' : '—'} label="Min · 7d" />
    <StatBox id="cWkKcal" value={week.kcal ? week.kcal : '—'} label="Kcal · 7d" />
  </div>

  <Card.Root id="cardioCard" class="mb-4 bg-gradient-to-br from-card to-secondary p-3.5">
    <Label class="mb-1.5 block">Modality</Label>
    <NativeSelect id="cardioMod" value={modId} onchange={(e) => pick((e.currentTarget as HTMLSelectElement).value)}>
      <option value="" disabled>Choose…</option>
      {#each MODALITIES as m}<option value={m.id}>{m.name}</option>{/each}
    </NativeSelect>

    {#if mod}
      <div id="cardio-log" class="log open grid grid-cols-3 gap-2 pt-3">
        {#each mod.fields as fd (fd.k)}
          <div class="min-w-0">
            <Label class="mb-1 block">{fd.label}{fd.required ? ' *' : ''}</Label>
            {#if fd.k === 'intensity'}
              <NativeSelect class="cf text-center" data-k="intensity" disabled={!!nums.watts} bind:value={f.intensity}>
                {#each BIKE_EFFORT as e}<option value={String(e.v)}>{e.label}</option>{/each}
              </NativeSelect>
            {:else}
              <Input class="cf text-center" data-k={fd.k} type="number" inputmode={fd.mode} placeholder={fd.unit} bind:value={f[fd.k]} />
            {/if}
          </div>
        {/each}
        <div class="min-w-0">
          <Label class="mb-1 block">Weight</Label>
          <Input id="cardioBw" class="text-center" type="number" inputmode="decimal" placeholder={bwKgSaved != null ? String(round1(convW(bwKgSaved, 'kg', app.bwUnit))) : app.bwUnit} bind:value={bw} />
        </div>
      </div>

      <div id="kcalEst" class="mt-3 mb-2 rounded-md border bg-background/40 px-3 py-2.5 text-center">
        {#if nums.kcalDevice != null}
          <b class="tabular text-2xl font-extrabold text-warning">{Math.round(nums.kcalDevice)}</b> <span class="text-xs text-muted-foreground">kcal (machine){est != null ? ` · est. ${Math.round(est)}` : ''}</span>
        {:else if est != null}
          <b class="tabular text-2xl font-extrabold text-warning">{Math.round(est)}</b> <span class="text-xs text-muted-foreground">kcal estimated</span>
        {:else}
          <span class="text-xs text-muted-foreground">{bwKg == null ? 'Enter your weight to estimate calories' : mod.id === 'treadmill' ? 'Enter time and distance or speed' : 'Enter time to estimate calories'}</span>
        {/if}
      </div>
      <p class="mb-2 text-[11px] leading-snug text-dim">{mod.note}</p>
      <SaveButton id="cardioSave" label="Save cardio" onsave={save} />
    {/if}
  </Card.Root>

  <div class="mb-1.5 text-[11px] font-bold uppercase tracking-[.1em] text-muted-foreground">Recent</div>
  <div id="cardioList" class="flex flex-col gap-2">
    {#each logs.slice(0, 15) as r (r.id)}
      <Card.Root class="c-item flex-row items-center justify-between gap-3 px-3.5 py-2.5">
        <div class="min-w-0">
          <b class="text-sm">{modName(r)}</b> <span class="text-[11px] text-dim">{r.date}</span>
          <div class="tabular truncate text-xs text-muted-foreground">{summary(r)}</div>
        </div>
        <div class="tabular shrink-0 text-right text-sm font-bold text-warning">{r.kcal != null ? r.kcal + ' kcal' : '—'}</div>
      </Card.Root>
    {:else}
      <p class="text-[13px] text-muted-foreground">No cardio logged yet.</p>
    {/each}
  </div>
</div>
