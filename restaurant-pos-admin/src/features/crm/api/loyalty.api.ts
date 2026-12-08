import { apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import type { CustomerLoyaltyResponse, LoyaltyTier, LoyaltyTxType } from '../types/crm.types.js';

export const loyaltyApi = {
  listTiers: (businessId: string) =>
    apiGet<LoyaltyTier[]>(`/businesses/${businessId}/loyalty/tiers`),

  createTier: (
    businessId: string,
    payload: {
      name: string;
      minimumPoints: string;
      multiplier?: string;
      benefits?: Record<string, unknown>;
      isDefault?: boolean;
    },
  ) => apiPost<LoyaltyTier>(`/businesses/${businessId}/loyalty/tiers`, payload),

  updateTier: (
    businessId: string,
    tierId: string,
    payload: Partial<{
      name: string;
      minimumPoints: string;
      multiplier: string;
      benefits: Record<string, unknown>;
      isDefault: boolean;
    }>,
  ) => apiPatch<LoyaltyTier>(`/businesses/${businessId}/loyalty/tiers/${tierId}`, payload),

  getCustomerLoyalty: (customerId: string, page = 1) =>
    apiGet<CustomerLoyaltyResponse>(`/customers/${customerId}/loyalty`, {
      params: { page, limit: 20 },
    }),

  recordTransaction: (
    customerId: string,
    payload: { outletId: string; txType: LoyaltyTxType; points: string; notes?: string },
  ) => apiPost(`/customers/${customerId}/loyalty`, payload),

  redeemPoints: (
    customerId: string,
    payload: { outletId: string; points: string; notes?: string },
  ) => apiPost(`/customers/${customerId}/loyalty/redeem`, payload),
};
