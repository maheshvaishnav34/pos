import type { ResolvedDashboardScope, ResolvedDateRange } from './dashboard-query.interface.js';

export const DASHBOARD_CACHE_PORT = Symbol('DASHBOARD_CACHE_PORT');

export interface DashboardCacheKeyParams {
  endpoint: string;
  scope: ResolvedDashboardScope;
  dateRange: ResolvedDateRange;
  extra?: Record<string, string | number | undefined>;
}

export interface DashboardCachePort {
  buildKey(params: DashboardCacheKeyParams): string;
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds?: number): Promise<void>;
  invalidateByBusiness(businessId: string): Promise<void>;
  invalidateByOutlet(businessId: string, outletId: string): Promise<void>;
  clearAll(): Promise<void>;
}
