import {
  enqueueEncryptedOrder,
  listEncryptedOrders,
  listOfflinePrintJobs,
  removeOfflinePrintJob,
  removeSyncedOrder,
  updateOrderSyncStatus,
} from '@/lib/offline-db.js';
import { create } from 'zustand';

export const OFFLINE_ORDERS_STORAGE_KEY = 'pos-offline-orders-queue';
export const FAILED_PRINT_STORAGE_KEY = 'pos-failed-print-queue';
export const LAST_SYNCED_STORAGE_KEY = 'pos-last-synced-at';

export interface OfflineOrderQueueEntry {
  idempotencyKey: string;
  clientTempId: string;
  outletId?: string;
  orderType: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' | 'QR_ORDER' | 'PHONE_ORDER';
  tableId?: string;
  guestName?: string;
  guestPhone?: string;
  paidAmount?: string;
  paymentMethod?: string;
  items: Array<{ menuItemId: string; variantId?: string; quantity: number; notes?: string }>;
  queuedAt?: string;
  syncStatus?: 'QUEUED' | 'CONFLICT' | 'FAILED';
  conflictMessage?: string;
}

export interface FailedPrintJob {
  id: string;
  label: string;
  createdAt: string;
  error: string;
}

export interface SyncLogItem {
  clientTempId: string;
  idempotencyKey: string;
  status: string;
  orderNumber?: string;
  message?: string;
  timestamp: string;
}

export function readOfflineOrdersQueue(): OfflineOrderQueueEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_ORDERS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as OfflineOrderQueueEntry[]) : [];
  } catch {
    return [];
  }
}

export function writeOfflineOrdersQueue(entries: OfflineOrderQueueEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    if (entries.length === 0) {
      window.localStorage.removeItem(OFFLINE_ORDERS_STORAGE_KEY);
    } else {
      window.localStorage.setItem(OFFLINE_ORDERS_STORAGE_KEY, JSON.stringify(entries));
    }
  } catch {
    // ignore quota issues
  }
}

function readFailedPrintQueue(): FailedPrintJob[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FAILED_PRINT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as FailedPrintJob[]) : [];
  } catch {
    return [];
  }
}

function readLastSyncedAt(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(LAST_SYNCED_STORAGE_KEY);
  } catch {
    return null;
  }
}

interface OfflineSyncState {
  isOnline: boolean;
  isSyncing: boolean;
  pendingOrders: OfflineOrderQueueEntry[];
  failedPrints: FailedPrintJob[];
  syncLogs: SyncLogItem[];
  lastSyncedAt: string | null;
  setOnline: (online: boolean) => void;
  setSyncing: (syncing: boolean) => void;
  hydrateFromEncryptedDb: (outletId?: string) => Promise<void>;
  enqueueOrder: (outletId: string, entry: OfflineOrderQueueEntry) => Promise<void>;
  markOrderResolved: (idempotencyKey: string, log: Omit<SyncLogItem, 'timestamp'>) => Promise<void>;
  markOrderConflict: (
    idempotencyKey: string,
    clientTempId: string,
    message: string,
  ) => Promise<void>;
  refreshQueues: () => void;
  markSyncedNow: () => void;
  addFailedPrintJob: (job: Omit<FailedPrintJob, 'id' | 'createdAt'>) => void;
  removeFailedPrintJob: (id: string) => void;
}

export const useOfflineSyncStore = create<OfflineSyncState>((set, get) => ({
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  isSyncing: false,
  pendingOrders: readOfflineOrdersQueue(),
  failedPrints: readFailedPrintQueue(),
  syncLogs: [],
  lastSyncedAt: readLastSyncedAt(),

  setOnline: (isOnline) => set({ isOnline }),
  setSyncing: (isSyncing) => set({ isSyncing }),

  hydrateFromEncryptedDb: async (outletId) => {
    const [dbOrders, dbPrints] = await Promise.all([
      listEncryptedOrders<OfflineOrderQueueEntry>(outletId),
      listOfflinePrintJobs(),
    ]);

    const localOrders = readOfflineOrdersQueue();
    const mergedMap = new Map<string, OfflineOrderQueueEntry>();
    for (const item of localOrders) {
      mergedMap.set(item.idempotencyKey, item);
    }
    for (const row of dbOrders) {
      mergedMap.set(row.idempotencyKey, {
        ...row.data,
        outletId: row.outletId,
        syncStatus: row.status,
        conflictMessage: row.conflictMessage,
      });
    }

    const mergedOrders = Array.from(mergedMap.values());
    writeOfflineOrdersQueue(mergedOrders);

    const localPrints = readFailedPrintQueue();
    const printMap = new Map<string, FailedPrintJob>();
    for (const p of localPrints) printMap.set(p.id, p);
    for (const row of dbPrints) {
      printMap.set(row.id, {
        id: row.id,
        label: row.label,
        error: row.error,
        createdAt: new Date(row.createdAt).toISOString(),
      });
    }

    set({
      pendingOrders: mergedOrders,
      failedPrints: Array.from(printMap.values()),
    });
  },

  enqueueOrder: async (outletId, entry) => {
    const withMeta: OfflineOrderQueueEntry = {
      ...entry,
      outletId,
      queuedAt: entry.queuedAt ?? new Date().toISOString(),
      syncStatus: 'QUEUED',
    };
    const next = [...readOfflineOrdersQueue(), withMeta];
    writeOfflineOrdersQueue(next);
    set({ pendingOrders: next });
    await enqueueEncryptedOrder(outletId, withMeta);
  },

  markOrderResolved: async (idempotencyKey, log) => {
    await removeSyncedOrder(idempotencyKey);
    const remaining = readOfflineOrdersQueue().filter((o) => o.idempotencyKey !== idempotencyKey);
    writeOfflineOrdersQueue(remaining);
    set((state) => ({
      pendingOrders: remaining,
      syncLogs: [{ ...log, timestamp: new Date().toISOString() }, ...state.syncLogs.slice(0, 19)],
    }));
  },

  markOrderConflict: async (idempotencyKey, clientTempId, message) => {
    await updateOrderSyncStatus(idempotencyKey, 'CONFLICT', message);
    const updated = readOfflineOrdersQueue().map((o) =>
      o.idempotencyKey === idempotencyKey
        ? { ...o, syncStatus: 'CONFLICT' as const, conflictMessage: message }
        : o,
    );
    writeOfflineOrdersQueue(updated);
    set((state) => ({
      pendingOrders: updated,
      syncLogs: [
        {
          clientTempId,
          idempotencyKey,
          status: 'CONFLICT',
          message,
          timestamp: new Date().toISOString(),
        },
        ...state.syncLogs.slice(0, 19),
      ],
    }));
  },

  refreshQueues: () =>
    set({
      pendingOrders: readOfflineOrdersQueue(),
      failedPrints: readFailedPrintQueue(),
      lastSyncedAt: readLastSyncedAt(),
    }),

  markSyncedNow: () => {
    const now = new Date().toISOString();
    try {
      window.localStorage.setItem(LAST_SYNCED_STORAGE_KEY, now);
    } catch {
      // ignore
    }
    set({
      lastSyncedAt: now,
      pendingOrders: readOfflineOrdersQueue(),
    });
  },

  addFailedPrintJob: (job) => {
    const next: FailedPrintJob[] = [
      {
        id: `prt-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        createdAt: new Date().toISOString(),
        ...job,
      },
      ...get().failedPrints.slice(0, 49),
    ];
    try {
      window.localStorage.setItem(FAILED_PRINT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    set({ failedPrints: next });
  },

  removeFailedPrintJob: (id) => {
    void removeOfflinePrintJob(id);
    const next = get().failedPrints.filter((j) => j.id !== id);
    try {
      window.localStorage.setItem(FAILED_PRINT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    set({ failedPrints: next });
  },
}));
