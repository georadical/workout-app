<script lang="ts">
  import { onMount } from 'svelte';
  import { openDB } from '$lib/db';
  import { app } from '$lib/state.svelte';
  import { timer } from '$lib/timer.svelte';
  import { Button } from '$lib/components/ui/button';
  import TimerIcon from '@lucide/svelte/icons/timer';
  import TopBar from './components/TopBar.svelte';
  import SessionView from './components/SessionView.svelte';
  import SettingsSheet from './components/SettingsSheet.svelte';
  import AdherenceView from './components/AdherenceView.svelte';
  import DashboardView from './components/DashboardView.svelte';
  import TimerView from './components/TimerView.svelte';

  let settings = $state(false);
  let habit = $state(false);
  let dash = $state(false);

  onMount(async () => {
    try { await openDB(); } catch { /* memory fallback */ }
    try { await navigator.storage?.persist?.(); } catch { /* ignore */ }
    try { await app.load(); } catch { /* ignore */ }
    app.ready = true;
    timer.drawIdle();
  });
</script>

<div class="safe-t mx-auto flex min-h-dvh max-w-[560px] flex-col">
  {#if app.ready}
    <TopBar onDash={() => (dash = true)} onHabit={() => (habit = true)} onSettings={() => (settings = true)} />
    <SessionView />
  {/if}
</div>

<Button id="fab" variant="destructive" class="fixed bottom-[calc(16px+env(safe-area-inset-bottom,0px))] left-1/2 z-20 h-12 -translate-x-1/2 rounded-full px-6 font-extrabold uppercase tracking-[.06em] shadow-[0_8px_28px_rgba(0,0,0,.5)]" onclick={() => timer.show()}>
  <TimerIcon />Timer
</Button>

<SettingsSheet bind:open={settings} />
<AdherenceView bind:open={habit} />
<DashboardView bind:open={dash} />
<TimerView />
