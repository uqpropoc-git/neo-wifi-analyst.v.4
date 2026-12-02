// Penyimpanan lokal IndexedDB, dengan cadangan memori bila diblokir browser.
const DB_NAME = 'neo-wifi-analyst';
const STORES = { scans: 'id', reports: 'id', kv: 'key' };
const memory = { scans: new Map(), reports: new Map(), kv: new Map() };
let dbPromise;

export let persistent = true;

function open() {
  dbPromise ||= new Promise((resolve) => {
    const fail = () => { persistent = false; resolve(null); };
    if (!globalThis.indexedDB) { fail(); return; }
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        for (const [name, keyPath] of Object.entries(STORES)) {
          if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name, { keyPath });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = fail;
    } catch { fail(); }
  });
  return dbPromise;
}

async function run(store, mode, action, fallback) {
  const db = await open();
  if (!db) return fallback(memory[store]);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = action(tx.objectStore(store));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const put = (store, value) =>
  run(store, 'readwrite', (s) => s.put(value), (m) => { m.set(value[STORES[store]], value); });
export const get = (store, key) => run(store, 'readonly', (s) => s.get(key), (m) => m.get(key));
export const getAll = (store) => run(store, 'readonly', (s) => s.getAll(), (m) => [...m.values()]);
export const remove = (store, key) => run(store, 'readwrite', (s) => s.delete(key), (m) => { m.delete(key); });

export const kvGet = async (key) => (await get('kv', key))?.value;
export const kvSet = (key, value) => put('kv', { key, value });

/** Scan terbaru lebih dulu. */
export const listScans = async () =>
  (await getAll('scans')).sort((a, b) => b.timestamp.localeCompare(a.timestamp));

export async function lastScan() {
  const id = await kvGet('lastScanId');
  return (id && (await get('scans', id))) || (await listScans())[0] || null;
}

export async function saveScan(scan) {
  await put('scans', scan);
  await kvSet('lastScanId', scan.id);
}
