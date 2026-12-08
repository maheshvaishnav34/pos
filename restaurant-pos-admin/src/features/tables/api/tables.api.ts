import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import {
  normalizePaginatedResult,
  type FlatPaginatedResult,
  type PaginatedResult,
} from '@/types/api.types.js';

export type TableStatus = 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'CLEANING';
export type ReservationStatus =
  'PENDING' | 'CONFIRMED' | 'SEATED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export interface FloorSection {
  id: string;
  outletId: string;
  name: string;
  code: string;
  sortOrder: number;
  isActive: boolean;
  _count?: { tables: number };
}

export interface TableRecord {
  id: string;
  outletId: string;
  sectionId: string;
  tableNumber: string;
  capacity: number;
  status: TableStatus;
  isActive: boolean;
  section?: { id: string; name: string };
}

export interface ReservationRecord {
  id: string;
  outletId: string;
  tableId: string | null;
  guestName: string;
  guestPhone: string;
  partySize: number;
  reservedAt: string;
  status: ReservationStatus;
  specialRequests?: string | null;
  isWaitlist?: boolean;
  table?: { id: string; tableNumber: string } | null;
}

export const tablesApi = {
  listSections: (outletId: string) => apiGet<FloorSection[]>(`/outlets/${outletId}/sections`),

  createSection: (outletId: string, payload: { name: string; code: string; sortOrder?: number }) =>
    apiPost<FloorSection>(`/outlets/${outletId}/sections`, payload),

  deleteSection: (outletId: string, id: string) =>
    apiDelete<unknown>(`/outlets/${outletId}/sections/${id}`),

  listTables: async (outletId: string): Promise<TableRecord[]> => {
    const raw = await apiGet<
      TableRecord[] | PaginatedResult<TableRecord> | FlatPaginatedResult<TableRecord>
    >(`/outlets/${outletId}/tables`);
    if (Array.isArray(raw)) return raw;
    return normalizePaginatedResult(raw).items;
  },

  createTable: (
    outletId: string,
    payload: { sectionId: string; tableNumber: string; capacity: number },
  ) => apiPost<TableRecord>(`/outlets/${outletId}/tables`, payload),

  updateTableStatus: (outletId: string, tableId: string, status: TableStatus) =>
    apiPatch<TableRecord>(`/outlets/${outletId}/tables/${tableId}/status`, { status }),

  getTableQrPayload: (outletId: string, tableId: string) =>
    apiGet<{ outletCode: string; tableNumber: string; qrPath: string; qrUrl: string }>(
      `/outlets/${outletId}/tables/${tableId}/qr-payload`,
    ),

  listReservations: async (
    outletId: string,
    params: { status?: ReservationStatus; page?: number; limit?: number } = {},
  ): Promise<PaginatedResult<ReservationRecord>> => {
    const raw = await apiGet<
      | ReservationRecord[]
      | PaginatedResult<ReservationRecord>
      | FlatPaginatedResult<ReservationRecord>
    >(`/outlets/${outletId}/reservations`, { params: cleanQueryParams(params) });
    if (Array.isArray(raw)) {
      return {
        items: raw,
        meta: { page: 1, limit: raw.length || 20, total: raw.length, totalPages: 1 },
      };
    }
    return normalizePaginatedResult(raw);
  },

  listWaitlist: (outletId: string) =>
    apiGet<ReservationRecord[]>(`/outlets/${outletId}/reservations/waitlist`),

  createReservation: (
    outletId: string,
    payload: {
      guestName: string;
      guestPhone: string;
      partySize: number;
      reservedAt: string;
      tableId?: string;
      specialRequests?: string;
    },
  ) => apiPost<ReservationRecord>(`/outlets/${outletId}/reservations`, payload),

  transitionReservation: (
    outletId: string,
    id: string,
    action: 'confirm' | 'seat' | 'complete' | 'cancel' | 'no-show',
  ) => apiPatch<ReservationRecord>(`/outlets/${outletId}/reservations/${id}/${action}`, {}),
};
