// IndexedDB `recompLog` v1 / store `logs` — identical to the classic app so
// existing data on the phone is read as-is. In-memory fallback if IDB fails.
export type Rec = { id: string; key: string; date?: string; ts?: number; [k: string]: any };

const mem = new Map<string, Rec>();
let idb: IDBDatabase | null = null;

export function openDB(): Promise<boolean> {
  return new Promise((res) => {
    try {
      const r = indexedDB.open('recompLog', 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('logs')) {
          const st = db.createObjectStore('logs', { keyPath: 'id' });
          st.createIndex('byKey', 'key', { unique: false });
        }
      };
      r.onsuccess = () => { idb = r.result; res(true); };
      r.onerror = () => res(false);
    } catch { res(false); }
  });
}

export const hasIDB = () => !!idb;

export function saveLog(rec: Rec): Promise<void> {
  mem.set(rec.id, rec);
  if (!idb) return Promise.resolve();
  return new Promise((res) => {
    try {
      const tx = idb!.transaction('logs', 'readwrite');
      tx.objectStore('logs').put(rec);
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    } catch { res(); }
  });
}

export function getLogs(key: string): Promise<Rec[]> {
  if (idb) {
    return new Promise((res) => {
      try {
        const req = idb!.transaction('logs', 'readonly').objectStore('logs').index('byKey').getAll(key);
        req.onsuccess = () => res(req.result || []);
        req.onerror = () => res([]);
      } catch { res([]); }
    });
  }
  return Promise.resolve([...mem.values()].filter((r) => r.key === key));
}

export function allRecords(): Promise<Rec[]> {
  if (idb) {
    return new Promise((res) => {
      try {
        const req = idb!.transaction('logs', 'readonly').objectStore('logs').getAll();
        req.onsuccess = () => res(req.result || []);
        req.onerror = () => res([]);
      } catch { res([]); }
    });
  }
  return Promise.resolve([...mem.values()]);
}

export const latest = (logs: Rec[]) => [...logs].sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0))[0];
