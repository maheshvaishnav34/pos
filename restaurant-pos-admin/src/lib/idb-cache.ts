const DB_NAME = 'restaurant-pos-admin-idb';
const DB_VERSION = 1;
const STORE_CATALOG_CACHE = 'catalog_cache';
const STORE_FORM_DRAFTS = 'form_drafts';

export interface CachedRecord<T> {
  key: string;
  value: T;
  updatedAt: number;
  expiresAt: number | null;
}

const memoryFallback = new Map<string, CachedRecord<unknown>>();

function hasIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_CATALOG_CACHE)) {
        db.createObjectStore(STORE_CATALOG_CACHE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_FORM_DRAFTS)) {
        db.createObjectStore(STORE_FORM_DRAFTS, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function putRecord<T>(
  storeName: string,
  key: string,
  value: T,
  ttlMs?: number,
): Promise<void> {
  const now = Date.now();
  const record: CachedRecord<T> = {
    key,
    value,
    updatedAt: now,
    expiresAt: typeof ttlMs === 'number' ? now + ttlMs : null,
  };

  if (!hasIndexedDb()) {
    memoryFallback.set(`${storeName}:${key}`, record);
    return;
  }

  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to write IndexedDB record'));
  });
  db.close();
}

async function getRecord<T>(storeName: string, key: string): Promise<CachedRecord<T> | null> {
  if (!hasIndexedDb()) {
    const found = memoryFallback.get(`${storeName}:${key}`) as CachedRecord<T> | undefined;
    if (!found) return null;
    if (found.expiresAt !== null && Date.now() > found.expiresAt) {
      memoryFallback.delete(`${storeName}:${key}`);
      return null;
    }
    return found;
  }

  const db = await openDatabase();
  const result = await new Promise<CachedRecord<T> | undefined>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as CachedRecord<T> | undefined);
    req.onerror = () => reject(req.error ?? new Error('Failed to read IndexedDB record'));
  });
  db.close();

  if (!result) return null;
  if (result.expiresAt !== null && Date.now() > result.expiresAt) {
    await deleteRecord(storeName, key);
    return null;
  }
  return result;
}

async function deleteRecord(storeName: string, key: string): Promise<void> {
  if (!hasIndexedDb()) {
    memoryFallback.delete(`${storeName}:${key}`);
    return;
  }

  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete IndexedDB record'));
  });
  db.close();
}

export const idbCache = {
  setCatalog: <T>(key: string, value: T, ttlMs = 15 * 60 * 1000) =>
    putRecord(STORE_CATALOG_CACHE, key, value, ttlMs),
  getCatalog: <T>(key: string) => getRecord<T>(STORE_CATALOG_CACHE, key),
  removeCatalog: (key: string) => deleteRecord(STORE_CATALOG_CACHE, key),
  saveDraft: <T>(key: string, value: T) => putRecord(STORE_FORM_DRAFTS, key, value),
  getDraft: <T>(key: string) => getRecord<T>(STORE_FORM_DRAFTS, key),
  clearDraft: (key: string) => deleteRecord(STORE_FORM_DRAFTS, key),
};
