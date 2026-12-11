// Manual backup, same format as the classic app: {app:'recomp4d', schema:1, ...}
import { allRecords, saveLog } from './db';
import { todayStr } from './logic';
import { app } from './state.svelte';
import { sync } from './sync.svelte';

export async function exportBackup() {
  const all = (await allRecords()).filter((r) => r.id);
  const payload = { app: 'recomp4d', schema: 1, exportedAt: new Date().toISOString(), cycle: app.cycle, logs: all };
  const json = JSON.stringify(payload, null, 2);
  const fname = `recomp-backup-${todayStr()}.json`;
  const blob = new Blob([json], { type: 'application/json' });
  try {
    const file = new File([blob], fname, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: fname });
      return;
    }
  } catch (e: any) { if (e?.name === 'AbortError') return; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fname; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importBackup(file: File): Promise<string> {
  try {
    const data = JSON.parse(await file.text());
    const logs = Array.isArray(data.logs) ? data.logs : [];
    for (const rec of logs) if (rec && rec.id && rec.key) { await saveLog(rec); sync.markDirty(rec.id); }
    if (data.cycle) await app.setCycle(data.cycle);
    await app.load();
    app.version++;
    return `Imported ${logs.length} records.`;
  } catch {
    return 'Import failed: not a valid backup file.';
  }
}
