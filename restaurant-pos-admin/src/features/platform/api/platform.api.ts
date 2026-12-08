import { apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import {
  normalizePaginatedResult,
  type FlatPaginatedResult,
  type PaginatedResult,
} from '@/types/api.types.js';
import type {
  PlatformAuditLog,
  PlatformBusinessRecord,
  PlatformSubscriptionPlan,
  PlatformSystemHealth,
  SubscriptionStatus,
  TenantSubscriptionRecord,
  UpsertSubscriptionPlanPayload,
} from '../types/platform.types.js';

function unwrapList<T>(raw: T[] | PaginatedResult<T> | FlatPaginatedResult<T>): T[] {
  if (Array.isArray(raw)) return raw;
  return normalizePaginatedResult(raw).items;
}

export const platformApi = {
  listBusinesses: async (
    params: {
      page?: number;
      limit?: number;
      search?: string;
      status?: string;
      isSuspended?: boolean;
    } = {},
  ): Promise<PaginatedResult<PlatformBusinessRecord>> => {
    const raw = await apiGet<
      PaginatedResult<PlatformBusinessRecord> | FlatPaginatedResult<PlatformBusinessRecord>
    >('/platform/businesses', { params: cleanQueryParams(params) });
    return normalizePaginatedResult(raw);
  },

  createBusiness: (payload: {
    name: string;
    businessCode: string;
    legalName?: string;
    gstin?: string;
    email?: string;
    phone?: string;
  }) => apiPost<PlatformBusinessRecord>('/platform/businesses', payload),

  updateBusiness: (
    id: string,
    payload: Partial<{
      name: string;
      legalName: string;
      gstin: string;
      email: string;
      phone: string;
      isActive: boolean;
    }>,
  ) => apiPatch<PlatformBusinessRecord>(`/platform/businesses/${id}`, payload),

  suspendBusiness: (id: string, reason?: string) =>
    apiPatch<PlatformBusinessRecord>(
      `/platform/businesses/${id}/suspend`,
      reason ? { reason } : {},
    ),

  reactivateBusiness: (id: string, reason?: string) =>
    apiPatch<PlatformBusinessRecord>(
      `/platform/businesses/${id}/reactivate`,
      reason ? { reason } : {},
    ),

  getSystemHealth: () => apiGet<PlatformSystemHealth>('/platform/health/system'),

  listAuditLogs: async (
    params: { page?: number; limit?: number; businessId?: string; action?: string } = {},
  ): Promise<PaginatedResult<PlatformAuditLog>> => {
    const raw = await apiGet<
      PaginatedResult<PlatformAuditLog> | FlatPaginatedResult<PlatformAuditLog>
    >('/platform/audit-logs', { params: cleanQueryParams(params) });
    return normalizePaginatedResult(raw);
  },

  listPlans: async (): Promise<PlatformSubscriptionPlan[]> => {
    const raw = await apiGet<
      | PlatformSubscriptionPlan[]
      | PaginatedResult<PlatformSubscriptionPlan>
      | FlatPaginatedResult<PlatformSubscriptionPlan>
    >('/platform/subscription-plans');
    return unwrapList(raw);
  },

  createPlan: (payload: UpsertSubscriptionPlanPayload) =>
    apiPost<PlatformSubscriptionPlan>('/platform/subscription-plans', payload),

  updatePlan: (id: string, payload: Partial<UpsertSubscriptionPlanPayload>) =>
    apiPatch<PlatformSubscriptionPlan>(`/platform/subscription-plans/${id}`, payload),

  listSubscriptions: async (
    params: {
      businessId?: string;
      status?: SubscriptionStatus;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<TenantSubscriptionRecord[]> => {
    const raw = await apiGet<
      | TenantSubscriptionRecord[]
      | PaginatedResult<TenantSubscriptionRecord>
      | FlatPaginatedResult<TenantSubscriptionRecord>
    >('/platform/subscriptions', { params: cleanQueryParams(params) });
    return unwrapList(raw);
  },

  createSubscription: (payload: {
    businessId: string;
    planId: string;
    status: SubscriptionStatus;
    trialEndsAt?: string;
    currentPeriodStart?: string;
    currentPeriodEnd?: string;
  }) => apiPost<TenantSubscriptionRecord>('/platform/subscriptions', payload),

  updateSubscription: (
    id: string,
    payload: Partial<{
      planId: string;
      status: SubscriptionStatus;
      trialEndsAt: string;
      currentPeriodStart: string;
      currentPeriodEnd: string;
    }>,
  ) => apiPatch<TenantSubscriptionRecord>(`/platform/subscriptions/${id}`, payload),
};
