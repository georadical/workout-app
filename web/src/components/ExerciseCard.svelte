<script lang="ts">
  import { P, type WorkItem } from '$lib/catalog';
  import { getLogs, latest, type Rec } from '$lib/db';
  import { exType, fmtBwSet, rxParts } from '$lib/logic';
  import { app } from '$lib/state.svelte';
  import { progressionHint } from '$lib/recomp';
  import TrendingUp from '@lucide/svelte/icons/trending-up';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import * as Card from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import Play from '@lucide/svelte/icons/play';
  import X from '@lucide/svelte/icons/x';
  import Plus from '@lucide/svelte/icons/plus';
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronUp from '@lucide/svelte/icons/chevron-up';
  import { tick } from 'svelte';
  import { cn } from '$lib/utils';
  import EquipIcon from './EquipIcon.svelte';
  import SetLogger from './SetLogger.svelte';

  let { it, num, index, addIdx = null }: { it: WorkItem; num: string | number; index: number; addIdx?: number | null } = $props();
  const extra = $derived(addIdx != null);
  const ex = $derived(P.exercises[it.exerciseId] || { name: it.exerciseId });
  const rx = $derived(rxParts(it));
  let open = $state(false);
  /** a finished card is shown compact until the user expands it */
  let expanded = $state(false);
  let el = $state<HTMLElement | null>(null);
  let logs = $state<Rec[]>([]);

  $effect(() => { app.version; const k = app.recKey(it); getLogs(k).then((l) => (logs = l)); });
  /** this date's record (the sets shown on the card) */
  const cur = $derived(logs.find((r) => r.date === app.date));
  /** most recent earlier session, shown as reference only */
  const last = $derived(latest(logs.filter((r) => r.date! < app.date && r.sets?.length)));

  const t = $derived(exType(it));
  const hint = $derived(progressionHint(it, logs, app.date));
  function fmtSet(st: any, unit: string) {
    if (t === 'bw' || st.m) return fmtBwSet(st, unit);
    return t === 'weight' ? `${st.w ?? 0}${unit}×${st.r ?? 0}` : t === 'amrap' ? `${st.r ?? 0}` : `${st.sec ?? 0}s`;
  }
  const lastText = $derived(last ? (last.sets || []).map((st: any) => fmtSet(st, last!.unit || 'kg')).join(' · ') : '');
  const nSets = $derived(cur?.sets?.length || 0);
  const done = $derived(nSets > 0 && nSets >= (it.sets || 1));
  const compact = $derived(done && !expanded && !open);
  const active = $derived(app.lastKey === app.recKey(it));
  const doneText = $derived(cur ? (cur.sets || []).map((st: any) => fmtSet(st, cur!.unit || 'kg')).join(' · ') : '');

  /** Center the card just logged in the visible area (between the sticky session tabs
   *  and the bottom bar). Closing the form and the iOS keyboard shrinks the page, which
   *  used to leave half of another card in front of the user. */
  function centerCard() {
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vh = window.visualViewport?.height || window.innerHeight;
    const top = Math.max(0, document.getElementById('tabs')?.getBoundingClientRect().bottom ?? 0);
    const bottom = Math.min(vh, document.getElementById('bottomNav')?.getBoundingClientRect().top ?? vh);
    const room = bottom - top;
    // fits: center it; taller than the room: show its end (latest set + Add work)
    const want = r.height <= room ? top + (room - r.height) / 2 : bottom - r.height;
    const dy = r.top - want;
    if (Math.abs(dy) > 4) window.scrollBy({ top: dy, behavior: 'smooth' });
  }
  async function onsaved() {
    open = false;
    expanded = false;
    app.lastKey = app.recKey(it);
    await tick();
    centerCard();
    // the keyboard closes a moment later on phones; check again once it has
    setTimeout(centerCard, 350);
  }
  function removeSet(i: number) {
    if (!cur) return;
    const sets = [...cur.sets]; sets.splice(i, 1);
    const ts = Date.now();
    app.save({ ...cur, sets, ts, updatedAt: ts });
  }
</script>

<Card.Root bind:ref={el} class={cn('ex mb-3 scroll-mt-16 overflow-hidden transition-colors', extra && 'ex-add border-success/25', done && 'ex-done border-success/40 bg-success/[.06]', active && !done && 'border-primary/60')} data-i={extra ? undefined : index} data-a={extra ? addIdx : undefined} data-done={done || undefined}>
  {#if compact}
  <button type="button" class="ex-compact flex w-full items-center gap-3 px-3.5 py-2.5 text-left" onclick={() => (expanded = true)} aria-expanded="false" aria-label="Show {ex.name}">
    <div class="relative shrink-0">
      <EquipIcon id={it.exerciseId} class="size-8 opacity-70" />
      <span class="absolute -top-1.5 -left-1.5 flex size-4 items-center justify-center rounded-full border border-background bg-success text-background"><Check class="size-2.5" strokeWidth={4} /></span>
    </div>
    <div class="min-w-0 flex-1">
      <div class="ex-name truncate text-sm font-bold text-muted-foreground">{ex.name}</div>
      <div class="done-sum tabular truncate text-[11px] text-dim">{doneText}</div>
    </div>
    <Badge variant="success" class="tabular">{nSets}/{it.sets}</Badge>
    <ChevronDown class="size-4 shrink-0 text-dim" />
  </button>
  {:else}
  <Card.Header class="items-start">
    <div class="relative shrink-0">
      <EquipIcon id={it.exerciseId} class="size-12" />
      <span class="absolute -top-1.5 -left-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border border-background bg-accent px-1 text-[10px] font-extrabold text-foreground">{num}</span>
    </div>
    <div class="min-w-0 flex-1">
      <Card.Title class="ex-name flex flex-wrap items-center gap-1.5">
        {ex.name}
        {#if extra}<Badge variant="success">extra</Badge>{/if}
        {#if nSets}<Badge variant={done ? 'success' : 'default'} class="set-count tabular">{nSets}/{it.sets}</Badge>{/if}
      </Card.Title>
      <div class="mt-0.5 text-[11px] text-dim">{ex.muscles || ''}</div>
      <div class="ex-rx tabular mt-1.5 text-[13px] font-bold text-primary">{rx.main}<span class="font-medium text-muted-foreground">{rx.rest}</span></div>
      {#if ex.cue}<div class="mt-1 text-xs italic text-muted-foreground">{ex.cue}</div>{/if}
      <div class="ex-last tabular mt-1.5 text-[11px] text-dim">
        {#if last}last <b class="font-semibold text-success">{last.date}</b>: {lastText}{:else}last: —{/if}
      </div>
      {#if hint}
        <div class={cn('prog-hint mt-1.5 flex items-start gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold', hint.kind === 'up' ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning')} data-kind={hint.kind}>
          {#if hint.kind === 'up'}<TrendingUp class="mt-px size-3.5 shrink-0" />{:else}<TriangleAlert class="mt-px size-3.5 shrink-0" />{/if}
          <span>{hint.text}</span>
        </div>
      {/if}
    </div>
    {#if done}
      <button type="button" class="collapse-btn -mt-1 -mr-1 flex size-8 shrink-0 items-center justify-center rounded text-dim hover:text-foreground" onclick={() => (expanded = false)} aria-label="Collapse"><ChevronUp class="size-4" /></button>
    {/if}
  </Card.Header>
  {#if cur?.sets?.length}
    <ol class="sets mx-4 mb-3 space-y-1.5">
      {#each cur.sets as st, i (i)}
        <li class="logged-set tabular flex items-center gap-2 rounded-md bg-secondary px-3 py-1.5 text-sm">
          <span class="w-12 shrink-0 text-[11px] font-bold uppercase text-muted-foreground">Set {i + 1}</span>
          <span class="flex-1 font-semibold">{fmtSet(st, cur.unit || 'kg')}</span>
          <button class="rmset -mr-1 flex size-8 items-center justify-center rounded text-dim hover:text-destructive" onclick={() => removeSet(i)} aria-label="Delete set {i + 1}"><X class="size-4" /></button>
        </li>
      {/each}
    </ol>
  {/if}
  {#if open}
    <div class="log open border-t px-3.5 py-3"><SetLogger {it} {cur} onclose={() => (open = false)} {onsaved} /></div>
  {/if}
  <Card.Footer class={cn(open && 'hidden')}>
    <Button variant="outline" class="logbtn flex-1 text-xs uppercase tracking-[.04em]" onclick={() => (open = true)}><Plus />Add work</Button>
    {#if extra}
      <Button variant="outline" size="icon" class="rmbtn h-11 w-11 text-destructive" onclick={() => app.removeAdd(addIdx!)} aria-label="Remove"><X /></Button>
    {/if}
    {#if ex.videoUrl}
      <Button variant="outline" size="icon" class="h-11 w-11" href={ex.videoUrl} target="_blank" rel="noopener" aria-label="Technique video"><Play /></Button>
    {/if}
  </Card.Footer>
  {/if}
</Card.Root>
