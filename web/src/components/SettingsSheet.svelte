<script lang="ts">
  import { app } from '$lib/state.svelte';
  import { hasIDB } from '$lib/db';
  import { exportBackup, importBackup } from '$lib/backup';
  import { sync } from '$lib/sync.svelte';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import * as Sheet from '$lib/components/ui/sheet';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import Download from '@lucide/svelte/icons/download';
  import Upload from '@lucide/svelte/icons/upload';

  let { open = $bindable(false) }: { open?: boolean } = $props();
  let cycle = $state('');
  let status = $state('Storage: checking…');
  let msg = $state('');
  let file: HTMLInputElement | null = $state(null);
  let token = $state('');
  const syncText = $derived.by(() => {
    const at = sync.lastSync ? new Date(sync.lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null;
    const pend = sync.pending ? ` · ${sync.pending} pending` : '';
    switch (sync.status) {
      case 'off': return 'Sync off: paste your token to turn it on.';
      case 'syncing': return 'Syncing…';
      case 'unauthorized': return '⚠ Wrong token: check SYNC_TOKEN in Railway.';
      case 'offline': return `Offline: changes are kept on this phone${pend}.`;
      case 'error': return `⚠ Server error, will retry${pend}.`;
      default: return at ? `Synced ✓ ${at}${pend}` : `Ready${pend}`;
    }
  });
  async function saveToken() { await sync.setToken(token); token = ''; }

  export async function ensurePersist() {
    try {
      if (navigator.storage?.persisted) {
        let p = await navigator.storage.persisted();
        if (!p && navigator.storage.persist) p = await navigator.storage.persist();
        return p;
      }
    } catch { /* ignore */ }
    return false;
  }
  async function renderStatus() {
    const persisted = await ensurePersist();
    const standalone = (navigator as any).standalone === true || matchMedia?.('(display-mode: standalone)').matches;
    let used = '';
    try { const est = await navigator.storage?.estimate?.(); if (est?.usage != null) used = ` · ${(est.usage / 1024 / 1024).toFixed(1)} MB used`; } catch { /* ignore */ }
    const parts = [!hasIDB() ? '⚠ IndexedDB unavailable: data is NOT being saved' : persisted ? 'Storage: persistent ✓' : 'Storage: not persistent (Safari may clear it)'];
    parts.push(standalone ? 'Home Screen app ✓' : 'in browser tab: add to Home Screen');
    status = parts.join(' · ') + used;
  }
  $effect(() => { if (open) { cycle = app.cycle; msg = ''; renderStatus(); } });
  function onOpenChange(o: boolean) {
    if (!o) { const v = cycle.trim(); if (v && v !== app.cycle) app.setCycle(v); }
  }
  async function onFile(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) msg = await importBackup(f);
    (e.target as HTMLInputElement).value = '';
  }
</script>

<Sheet.Root bind:open {onOpenChange}>
  <Sheet.Content id="sheet" onOpenAutoFocus={(e) => e.preventDefault()}>
    <Sheet.Title>Settings</Sheet.Title>
    <div class="flex flex-col gap-1.5">
      <Label for="cycleInput">Cycle (quarter label)</Label>
      <Input id="cycleInput" placeholder="2026-Q3" autocapitalize="off" bind:value={cycle} />
    </div>
    <div class="flex flex-col gap-1.5">
      <Label for="syncToken">Sync with server</Label>
      {#if !sync.hasToken || sync.status === 'unauthorized'}
        <div class="flex gap-2">
          <Input id="syncToken" type="password" autocomplete="off" autocapitalize="off" placeholder="SYNC_TOKEN" bind:value={token} />
          <Button id="syncSave" variant="outline" onclick={saveToken}>Save</Button>
        </div>
      {/if}
      <div class="flex items-center gap-2">
        <p id="syncStatus" class="flex-1 text-xs text-muted-foreground">{syncText}</p>
        {#if sync.hasToken}<Button id="syncNow" variant="ghost" size="sm" onclick={() => sync.now()}><RefreshCw />Sync now</Button>{/if}
      </div>
    </div>
    <Button id="exportBtn" size="lg" onclick={exportBackup}><Upload />Export backup → Drive / Files</Button>
    <Button id="importBtn" size="lg" variant="outline" onclick={() => file?.click()}><Download />Import backup</Button>
    <input id="importFile" bind:this={file} type="file" accept="application/json,.json" hidden onchange={onFile} />
    {#if msg}<p class="text-sm text-success">{msg}</p>{/if}
    <Sheet.Description id="storageStatus" class="text-[11px] leading-snug text-dim">{status}</Sheet.Description>
    <Sheet.Close id="sheetClose" class="h-11 rounded-md text-sm font-bold text-muted-foreground">Close</Sheet.Close>
  </Sheet.Content>
</Sheet.Root>
