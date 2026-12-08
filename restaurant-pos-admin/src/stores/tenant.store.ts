import type { AuthenticatedUser } from '@/types/auth.types.js';
import { create } from 'zustand';

interface TenantState {
  selectedBusinessId: string | null;
  selectedOutletId: string | null;
  setSelectedBusinessId: (businessId: string | null) => void;
  setSelectedOutletId: (outletId: string | null) => void;
  syncWithUser: (user: AuthenticatedUser | null) => void;
  reset: () => void;
}

export const useTenantStore = create<TenantState>((set, get) => ({
  selectedBusinessId: null,
  selectedOutletId: null,
  setSelectedBusinessId: (businessId) =>
    set({
      selectedBusinessId: businessId,
      selectedOutletId: null,
    }),
  setSelectedOutletId: (outletId) => set({ selectedOutletId: outletId }),
  syncWithUser: (user) => {
    if (!user) {
      set({ selectedBusinessId: null, selectedOutletId: null });
      return;
    }

    const { selectedBusinessId, selectedOutletId } = get();
    const activeBusinesses = user.businesses.filter((b) => b.isActive);
    const activeOutlets = user.outlets.filter((o) => o.isActive);

    let nextBusinessId = selectedBusinessId;
    if (!user.isSuperAdmin) {
      const stillAllowed =
        nextBusinessId !== null && activeBusinesses.some((b) => b.businessId === nextBusinessId);
      if (!stillAllowed) {
        nextBusinessId = activeBusinesses[0]?.businessId ?? activeOutlets[0]?.businessId ?? null;
      }
    }

    let nextOutletId = selectedOutletId;
    if (nextOutletId !== null) {
      const outletEntry = activeOutlets.find((o) => o.outletId === nextOutletId);
      const matchesBusiness =
        nextBusinessId === null || (outletEntry?.businessId ?? null) === nextBusinessId;
      if ((!user.isSuperAdmin && !outletEntry) || !matchesBusiness) {
        nextOutletId = null;
      }
    }

    if (
      !user.isSuperAdmin &&
      nextOutletId === null &&
      activeBusinesses.length <= 1 &&
      activeOutlets.length === 1
    ) {
      nextOutletId = activeOutlets[0]?.outletId ?? null;
    }

    set({
      selectedBusinessId: nextBusinessId,
      selectedOutletId: nextOutletId,
    });
  },
  reset: () => set({ selectedBusinessId: null, selectedOutletId: null }),
}));
