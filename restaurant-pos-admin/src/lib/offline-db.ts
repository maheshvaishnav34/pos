import Dexie, { type Table } from 'dexie';

export const OFFLINE_RETENTION_MS = 5 * 24 * 60 * 60 * 1000; // 5 days

export type CatalogCacheKind = 'menu' | 'categories' | 'tax' | 'tables';

export interface CatalogCacheRow {
  key: string;
  outletId: string;
  businessId: string;
  kind: CatalogCacheKind;
  encryptedPayload: string;
  updatedAt: number;
  expiresAt: number;
}

export interface OfflineOrderRow {
  idempotencyKey: string;
  clientTempId: string;
  outletId: string;
  encryptedPayload: string;
  status: 'QUEUED' | 'CONFLICT' | 'FAILED';
  conflictMessage?: string;
  createdAt: number;
  expiresAt: number;
}

export interface OfflinePrintJobRow {
  id: string;
  outletId: string;
  label: string;
  encryptedPayload: string;
  error: string;
  retries: number;
  createdAt: number;
  expiresAt: number;
}

interface CryptoKeyRow {
  id: string;
  rawKey: number[];
}

class PosOfflineDatabase extends Dexie {
  catalogCache!: Table<CatalogCacheRow, string>;
  offlineOrders!: Table<OfflineOrderRow, string>;
  printJobs!: Table<OfflinePrintJobRow, string>;
  metaKeys!: Table<CryptoKeyRow, string>;

  constructor() {
    super('petpooja_pos_offline_v1');
    this.version(1).stores({
      catalogCache: 'key, outletId, businessId, kind, expiresAt',
      offlineOrders: 'idempotencyKey, clientTempId, outletId, status, createdAt, expiresAt',
      printJobs: 'id, outletId, createdAt, expiresAt',
      metaKeys: 'id',
    });
  }
}

export const offlineDb = new PosOfflineDatabase();

const CRYPTO_KEY_RECORD_ID = 'aes-gcm-device-key';

async function getAesKey(): Promise<CryptoKey | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    return null;
  }

  try {
    const existing = await offlineDb.metaKeys.get(CRYPTO_KEY_RECORD_ID);
    let rawBytes: Uint8Array;

    if (existing?.rawKey?.length === 32) {
      rawBytes = new Uint8Array(existing.rawKey);
    } else {
      rawBytes = window.crypto.getRandomValues(new Uint8Array(32));
      await offlineDb.metaKeys.put({
        id: CRYPTO_KEY_RECORD_ID,
        rawKey: Array.from(rawBytes),
      });
    }

    return await window.crypto.subtle.importKey(
      'raw',
      rawBytes.buffer as ArrayBuffer,
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt'],
    );
  } catch {
    return null;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary);
}

function base64ToBytes(encoded: string): Uint8Array {
  const binary = atob(encoded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function encryptOfflinePayload(value: unknown): Promise<string> {
  const json = JSON.stringify(value);
  const key = await getAesKey();
  if (!key || typeof window === 'undefined' || !window.crypto?.getRandomValues) {
    return `plain:${json}`;
  }

  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(json);
  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    key,
    encoded,
  );
  return `aesgcm:${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(cipherBuffer))}`;
}

export async function decryptOfflinePayload<T>(payload: string): Promise<T | null> {
  try {
    if (payload.startsWith('plain:')) {
      return JSON.parse(payload.slice(6)) as T;
    }
    if (!payload.startsWith('aesgcm:')) {
      return JSON.parse(payload) as T;
    }

    const parts = payload.split(':');
    if (parts.length !== 3) return null;
    const key = await getAesKey();
    if (!key) return null;

    const iv = base64ToBytes(parts[1] ?? '');
    const cipher = base64ToBytes(parts[2] ?? '');
    const plainBuffer = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
      key,
      cipher.buffer as ArrayBuffer,
    );
    const decoded = new TextDecoder().decode(plainBuffer);
    return JSON.parse(decoded) as T;
  } catch {
    return null;
  }
}

export async function pruneExpiredOfflineRecords(now = Date.now()): Promise<void> {
  try {
    await Promise.all([
      offlineDb.catalogCache.where('expiresAt').below(now).delete(),
      offlineDb.offlineOrders.where('expiresAt').below(now).delete(),
      offlineDb.printJobs.where('expiresAt').below(now).delete(),
    ]);
  } catch {
    // IndexedDB may be unavailable in restricted/headless contexts
  }
}

export async function saveEncryptedCatalog(
  businessId: string,
  outletId: string,
  kind: CatalogCacheKind,
  data: unknown,
): Promise<void> {
  const now = Date.now();
  try {
    const encryptedPayload = await encryptOfflinePayload(data);
    await offlineDb.catalogCache.put({
      key: `${businessId}:${outletId}:${kind}`,
      businessId,
      outletId,
      kind,
      encryptedPayload,
      updatedAt: now,
      expiresAt: now + OFFLINE_RETENTION_MS,
    });
  } catch {
    // Ignore storage errors silently so online UX never breaks
  }
}

export async function readEncryptedCatalog<T>(
  businessId: string,
  outletId: string,
  kind: CatalogCacheKind,
): Promise<{ data: T; updatedAt: number } | null> {
  try {
    const row = await offlineDb.catalogCache.get(`${businessId}:${outletId}:${kind}`);
    if (!row || row.expiresAt < Date.now()) return null;
    const data = await decryptOfflinePayload<T>(row.encryptedPayload);
    if (!data) return null;
    return { data, updatedAt: row.updatedAt };
  } catch {
    return null;
  }
}

export async function enqueueEncryptedOrder<
  T extends { idempotencyKey: string; clientTempId: string },
>(outletId: string, entry: T): Promise<void> {
  const now = Date.now();
  try {
    const encryptedPayload = await encryptOfflinePayload(entry);
    await offlineDb.offlineOrders.put({
      idempotencyKey: entry.idempotencyKey,
      clientTempId: entry.clientTempId,
      outletId,
      encryptedPayload,
      status: 'QUEUED',
      createdAt: now,
      expiresAt: now + OFFLINE_RETENTION_MS,
    });
  } catch {
    // Fallback handled by localStorage mirror in store
  }
}

export async function listEncryptedOrders<T>(
  outletId?: string,
): Promise<Array<OfflineOrderRow & { data: T }>> {
  try {
    await pruneExpiredOfflineRecords();
    const rows = outletId
      ? await offlineDb.offlineOrders.where('outletId').equals(outletId).sortBy('createdAt')
      : await offlineDb.offlineOrders.orderBy('createdAt').toArray();
    const resolved: Array<OfflineOrderRow & { data: T }> = [];
    for (const row of rows) {
      const data = await decryptOfflinePayload<T>(row.encryptedPayload);
      if (data) resolved.push({ ...row, data });
    }
    return resolved;
  } catch {
    return [];
  }
}

export async function updateOrderSyncStatus(
  idempotencyKey: string,
  status: OfflineOrderRow['status'],
  conflictMessage?: string,
): Promise<void> {
  try {
    await offlineDb.offlineOrders.update(idempotencyKey, { status, conflictMessage });
  } catch {
    // ignore
  }
}

export async function removeSyncedOrder(idempotencyKey: string): Promise<void> {
  try {
    await offlineDb.offlineOrders.delete(idempotencyKey);
  } catch {
    // ignore
  }
}

export async function enqueueOfflinePrintJob<T>(
  id: string,
  outletId: string,
  label: string,
  payload: T,
  error: string,
): Promise<void> {
  const now = Date.now();
  try {
    const encryptedPayload = await encryptOfflinePayload(payload);
    await offlineDb.printJobs.put({
      id,
      outletId,
      label,
      encryptedPayload,
      error,
      retries: 0,
      createdAt: now,
      expiresAt: now + OFFLINE_RETENTION_MS,
    });
  } catch {
    // ignore
  }
}

export async function listOfflinePrintJobs<T>(): Promise<
  Array<OfflinePrintJobRow & { payload: T | null }>
> {
  try {
    await pruneExpiredOfflineRecords();
    const rows = await offlineDb.printJobs.orderBy('createdAt').reverse().toArray();
    return Promise.all(
      rows.map(async (row) => ({
        ...row,
        payload: await decryptOfflinePayload<T>(row.encryptedPayload),
      })),
    );
  } catch {
    return [];
  }
}

export async function removeOfflinePrintJob(id: string): Promise<void> {
  try {
    await offlineDb.printJobs.delete(id);
  } catch {
    // ignore
  }
}
