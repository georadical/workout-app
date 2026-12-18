<script lang="ts">
  import { onMount } from 'svelte';
  import { openDB } from '$lib/db';
  import { app } from '$lib/state.svelte';
  import { timer } from '$lib/timer.svelte';
  import { sync } from '$lib/sync.svelte';
  import TopBar from './components/TopBar.svelte';
  import SessionView from './components/SessionView.svelte';
  import SettingsSheet from './components/SettingsSheet.svelte';
  import AdherenceView from './components/AdherenceView.svelte';
  import DashboardView from './components/DashboardView.svelte';
  import TimerView from './components/TimerView.svelte';
  import CardioView from './components/CardioView.svelte';
  import BottomNav from './components/BottomNav.svelte';

  let settings = $state(false);

  onMount(async () => {
    try { await openDB(); } catch { /* memory fallback */ }
    try { await navigator.storage?.persist?.(); } catch { /* ignore */ }
    try { await app.load(); } catch { /* ignore */ }
    app.ready = true;
    timer.drawIdle();
    sync.onRemoteChanges = async () => { await app.load(false); app.version++; };
    sync.start();
  });
</script>

<div class="safe-t mx-auto flex min-h-dvh max-w-[560px] flex-col">
  {#if app.ready}
    <TopBar onSettings={() => (settings = true)} />
    <main class="flex-1 pb-[calc(96px+env(safe-area-inset-bottom,0px))]">
      {#if app.tab === 'strength'}<SessionView />
      {:else if app.tab === 'cardio'}<CardioView />
      {:else if app.tab === 'habits'}<AdherenceView />
      {:else}<DashboardView />{/if}
    </main>
    <BottomNav />
  {/if}
</div>


<SettingsSheet bind:open={settings} />
<TimerView />
