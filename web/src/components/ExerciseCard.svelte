<script lang="ts">
  import { P, type WorkItem } from '$lib/catalog';
  import { getLogs, latest, type Rec } from '$lib/db';
  import { exType, fmtBwSet, rxParts } from '$lib/logic';
  import { app } from '$lib/state.svelte';
  import { timer } from '$lib/timer.svelte';
  import * as Card from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import Play from '@lucide/svelte/icons/play';
  import X from '@lucide/svelte/icons/x';
  import TimerIcon from '@lucide/svelte/icons/timer';
  import ClipboardList from '@lucide/svelte/icons/clipboard-list';
  import { cn } from '$lib/utils';
  import EquipIcon from './EquipIcon.svelte';
  import SetLogger from './SetLogger.svelte';

  let { it, num, index, swapped = false, addIdx = null }: { it: WorkItem; num: string | number; index: number; swapped?: boolean; addIdx?: number | null } = $props();
  const extra = $derived(addIdx != null);
  const ex = $derived(P.exercises[it.exerciseId] || { name: it.exerciseId });
  const rx = $derived(rxParts(it));
  let open = $state(false);
  let last = $state<Rec | undefined>();

  $effect(() => { app.version; getLogs(app.recKey(it)).then((l) => (last = latest(l))); });

  const lastText = $derived.by(() => {
    if (!last) return '';
    const t = exType(it);
    if (last.type === 'bw') return (last.sets || []).map((st: any) => fmtBwSet(st, last!.unit || 'kg')).join(' · ');
    return (last.sets || []).map((st: any) => (t === 'weight' ? `${st.w || 0}${last!.unit || 'kg'}×${st.r || 0}` : t === 'amrap' ? `${st.r || 0}` : `${st.sec || 0}s`)).join(' · ');
  });
</script>

<Card.Root class={cn('ex mb-3 overflow-hidden', extra && 'ex-add border-success/25')} data-i={extra ? undefined : index} data-a={extra ? addIdx : undefined}>
  <Card.Header class="items-start">
    <div class={cn('relative flex size-11 shrink-0 items-center justify-center rounded-lg bg-secondary', extra ? 'text-success' : 'text-primary')}>
      <EquipIcon id={it.exerciseId} class="size-6.5" />
      <span class="absolute -top-1.5 -left-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-extrabold text-muted-foreground">{num}</span>
    </div>
    <div class="min-w-0 flex-1">
      <Card.Title class="ex-name flex flex-wrap items-center gap-1.5">
        {ex.name}
        {#if swapped}<Badge variant="warning">swap</Badge>{/if}
        {#if extra}<Badge variant="success">extra</Badge>{/if}
      </Card.Title>
      <div class="mt-0.5 text-[11px] text-dim">{ex.muscles || ''}</div>
      <div class="ex-rx tabular mt-1.5 text-[13px] font-bold text-primary">{rx.main}<span class="font-medium text-muted-foreground">{rx.rest}</span></div>
      {#if ex.cue}<div class="mt-1 text-xs italic text-muted-foreground">{ex.cue}</div>{/if}
      <div class="ex-last tabular mt-1.5 text-[11px] text-dim">
        {#if last}last <b class="font-semibold text-success">{last.date}</b>: {lastText}{:else}last: —{/if}
      </div>
    </div>
  </Card.Header>
  <Card.Footer>
    <Button variant="outline" class="logbtn flex-1 text-xs uppercase tracking-[.04em]" onclick={() => (open = !open)}><ClipboardList />Log sets</Button>
    <Button variant="outline" class="restbtn flex-1 text-xs uppercase tracking-[.04em] text-primary" onclick={() => timer.openRest(it.restSec)}><TimerIcon />Rest {it.restSec}s</Button>
    {#if extra}
      <Button variant="outline" size="icon" class="rmbtn h-11 w-11 text-destructive" onclick={() => app.removeAdd(addIdx!)} aria-label="Remove"><X /></Button>
    {/if}
    {#if ex.videoUrl}
      <Button variant="outline" size="icon" class="h-11 w-11" href={ex.videoUrl} target="_blank" rel="noopener" aria-label="Technique video"><Play /></Button>
    {/if}
  </Card.Footer>
  {#if open}
    <div class="log open border-t px-3.5 py-3"><SetLogger {it} /></div>
  {/if}
</Card.Root>
