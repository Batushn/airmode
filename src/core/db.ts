/** Tiny promise wrapper over IndexedDB with an in-memory fallback (private windows, blocked storage). */
const NAME = 'airmode';
const STORES = ['kv', 'drones', 'maps', 'recordings', 'times', 'progress', 'cache'] as const;
export type StoreName = (typeof STORES)[number];

let opening: Promise<IDBDatabase | null> | undefined;
const memory = new Map<string, Map<string, unknown>>(STORES.map((s) => [s, new Map()]));

function open(): Promise<IDBDatabase | null> {
  return (opening ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open(NAME, 1);
      req.onupgradeneeded = () => { for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = req.onblocked = () => resolve(null);
    } catch { resolve(null); }
  }));
}
async function run<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>, fallback: () => T): Promise<T> {
  const db = await open();
  if (!db) return fallback();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(store, mode).objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export const db = {
  get: <T>(store: StoreName, key: string) => run<T | undefined>(store, 'readonly', (s) => s.get(key), () => memory.get(store)!.get(key) as T | undefined),
  set: (store: StoreName, key: string, value: unknown) => run<IDBValidKey | void>(store, 'readwrite', (s) => s.put(value, key) as IDBRequest<IDBValidKey | void>, () => { memory.get(store)!.set(key, value); }),
  delete: (store: StoreName, key: string) => run<unknown>(store, 'readwrite', (s) => s.delete(key) as IDBRequest<unknown>, () => { memory.get(store)!.delete(key); }),
  all: <T>(store: StoreName) => run<T[]>(store, 'readonly', (s) => s.getAll(), () => [...memory.get(store)!.values()] as T[]),
  keys: (store: StoreName) => run<IDBValidKey[]>(store, 'readonly', (s) => s.getAllKeys(), () => [...memory.get(store)!.keys()]),
};
