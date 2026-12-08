/**
 * Zustand store — KDS kitchen ticket wall state matching backend `KotResponseDto`.
 */
import { create } from 'zustand';

export type KotStatus =
  'PENDING' | 'SENT' | 'ACCEPTED' | 'PREPARING' | 'READY' | 'BUMPED' | 'REJECTED';

export type OrderType = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' | 'QR_ORDER' | 'PHONE_ORDER';

export interface KotModifierItem {
  id: string;
  modifierGroupId: string;
  modifierOptionId: string;
  name: string;
  additionalPrice: string;
  quantity: number;
}

export interface KotItem {
  id: string;
  menuItemId: string;
  categoryId: string | null;
  name: string;
  variantName: string | null;
  quantity: number;
  status: string;
  notes?: string | null;
  modifiers?: KotModifierItem[];
}

export interface KotOrderSummary {
  id: string;
  orderNumber: string;
  orderType: OrderType;
  status: string;
  tableId: string | null;
  tableNumber: string | null;
}

export interface KOT {
  id: string;
  orderId: string;
  outletId: string;
  kotNumber: string;
  status: KotStatus;
  stationCode: string | null;
  sentAt: string | null;
  acceptedAt: string | null;
  preparedAt: string | null;
  readyAt: string | null;
  bumpedAt: string | null;
  rejectedAt: string | null;
  rejectReason: string | null;
  refiredFromKotId: string | null;
  createdById: string;
  order?: KotOrderSummary | null;
  items?: KotItem[];
  createdAt: string;
  updatedAt: string;
}

interface KitchenState {
  kotList: KOT[];
  selectedStationCode: string | null;
  isConnected: boolean;
  soundEnabled: boolean;
  addKot: (kot: KOT) => void;
  updateKot: (kotId: string, updates: Partial<KOT>) => void;
  removeKot: (kotId: string) => void;
  setKotList: (kots: KOT[]) => void;
  setStationCode: (stationCode: string | null) => void;
  setConnected: (connected: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
}

export const useKitchenStore = create<KitchenState>((set) => ({
  kotList: [],
  selectedStationCode: null,
  isConnected: false,
  soundEnabled: true,
  addKot: (kot) =>
    set((state) => ({
      kotList: [kot, ...state.kotList.filter((k) => k.id !== kot.id)],
    })),
  updateKot: (kotId, updates) =>
    set((state) => ({
      kotList: state.kotList.map((k) => (k.id === kotId ? { ...k, ...updates } : k)),
    })),
  removeKot: (kotId) =>
    set((state) => ({
      kotList: state.kotList.filter((k) => k.id !== kotId),
    })),
  setKotList: (kots) => set({ kotList: kots }),
  setStationCode: (stationCode) => set({ selectedStationCode: stationCode }),
  setConnected: (connected) => set({ isConnected: connected }),
  setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
}));
