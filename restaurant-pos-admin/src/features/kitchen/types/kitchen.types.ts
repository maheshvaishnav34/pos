import type { KOT, KotItem, KotStatus, OrderType } from '@/stores/kitchen.store.js';

export type { KOT, KotItem, KotStatus, OrderType };

export interface KitchenStation {
  id: string;
  outletId: string;
  name: string;
  code: string;
  itemCategories: string[];
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateStationPayload {
  name: string;
  code: string;
  itemCategories?: string[];
  isActive?: boolean;
  sortOrder?: number;
}

export interface UpdateStationPayload {
  name?: string;
  code?: string;
  itemCategories?: string[];
  isActive?: boolean;
  sortOrder?: number;
}

export interface KdsBootstrapResponse {
  outletId: string;
  stationCode: string | null;
  station: KitchenStation | null;
  activeKots: KOT[];
  totalActiveCount: number;
  bootstrappedAt: string;
}

export interface ListKotsParams {
  status?: KotStatus;
  stationCode?: string;
  orderId?: string;
  date?: string;
  page?: number;
  limit?: number;
}
