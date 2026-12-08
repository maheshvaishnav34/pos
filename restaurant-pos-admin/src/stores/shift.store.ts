/**
 * Zustand store — active cashier shift session matching backend `CashierShiftResponseDto`.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface ActiveShift {
  id: string;
  outletId: string;
  cashierId: string;
  status: 'OPEN' | 'CLOSED';
  openingBalance: string;
  closingBalance: string | null;
  expectedBalance: string | null;
  variance: string | null;
  varianceReason: string | null;
  openedAt: string;
  closedAt: string | null;
  managerApprovedById: string | null;
}

interface ShiftState {
  activeShift: ActiveShift | null;
  setShift: (shift: ActiveShift) => void;
  clearShift: () => void;
}

export const useShiftStore = create<ShiftState>()(
  persist(
    (set) => ({
      activeShift: null,
      setShift: (shift) => set({ activeShift: shift }),
      clearShift: () => set({ activeShift: null }),
    }),
    {
      name: 'pos-active-shift',
      storage: createJSONStorage(() => sessionStorage),
    },
  ),
);
