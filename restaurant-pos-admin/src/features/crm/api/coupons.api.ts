import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import {
  normalizePaginatedResult,
  type FlatPaginatedResult,
  type PaginatedResult,
} from '@/types/api.types.js';
import type { CouponRecord, CouponType, CouponValidationResult } from '../types/crm.types.js';

export const couponsApi = {
  list: async (
    businessId: string,
    params: { isActive?: boolean; page?: number; limit?: number } = {},
  ): Promise<PaginatedResult<CouponRecord>> => {
    const raw = await apiGet<PaginatedResult<CouponRecord> | FlatPaginatedResult<CouponRecord>>(
      `/businesses/${businessId}/coupons`,
      { params: cleanQueryParams(params) },
    );
    return normalizePaginatedResult(raw);
  },

  create: (
    businessId: string,
    payload: {
      code: string;
      name: string;
      description?: string;
      couponType: CouponType;
      discountValue: string;
      minimumOrderAmount?: string;
      maximumDiscountAmount?: string;
      usageLimit?: number;
      perCustomerLimit?: number;
      isActive?: boolean;
      validFrom: string;
      validTo: string;
    },
  ) => apiPost<CouponRecord>(`/businesses/${businessId}/coupons`, payload),

  update: (
    businessId: string,
    id: string,
    payload: Partial<{
      name: string;
      description: string;
      discountValue: string;
      minimumOrderAmount: string;
      maximumDiscountAmount: string;
      usageLimit: number;
      isActive: boolean;
      validFrom: string;
      validTo: string;
    }>,
  ) => apiPatch<CouponRecord>(`/businesses/${businessId}/coupons/${id}`, payload),

  remove: (businessId: string, id: string) => apiDelete(`/businesses/${businessId}/coupons/${id}`),

  validate: (payload: {
    businessId: string;
    code: string;
    orderAmount: string;
    customerId?: string;
  }) => apiPost<CouponValidationResult>('/coupons/validate', payload),
};
