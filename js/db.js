// Tiny IndexedDB wrapper. All data lives in this browser on this iPad.

const DB_NAME = 'reflect';
const VERSION = 2;
export const STORES = ['money', 'rules', 'diary', 'investments', 'goals', 'habits', 'checks', 'notes'];

let dbPromise = null;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of STORES) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function run(store, mode, fn) {
  return open().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const s = tx.objectStore(store);
        let result;
        Promise.resolve(fn(s)).then((r) => (result = r));
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      })
  );
}

export function getAll(store) {
  return open().then(
    (db) =>
      new Promise((resolve, reject) => {
        const req = db.transaction(store, 'readonly').objectStore(store).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      })
  );
}

export function put(store, item) {
  return run(store, 'readwrite', (s) => {
    s.put(item);
    return item;
  });
}

export function putMany(store, items) {
  return run(store, 'readwrite', (s) => {
    for (const item of items) s.put(item);
    return items.length;
  });
}

export function remove(store, id) {
  return run(store, 'readwrite', (s) => s.delete(id));
}

export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

/** Ask Safari to keep this data even when the iPad is low on space. */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch {}
  return false;
}
