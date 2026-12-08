import type { OutletStatus } from '../../../generated/prisma/enums.js';

export enum DashboardPeriodPreset {
  TODAY = 'TODAY',
  YESTERDAY = 'YESTERDAY',
  LAST_7_DAYS = 'LAST_7_DAYS',
  LAST_30_DAYS = 'LAST_30_DAYS',
  THIS_MONTH = 'THIS_MONTH',
  PREVIOUS_MONTH = 'PREVIOUS_MONTH',
  CUSTOM = 'CUSTOM',
}

export type DashboardScopeType = 'PLATFORM' | 'BUSINESS' | 'OUTLET';

export interface AuthorizedOutletSummary {
  id: string;
  businessId: string;
  outletName: string;
  outletCode: string;
  status: OutletStatus;
  isActive: boolean;
  city: string | null;
  timezone: string;
}

export interface ResolvedDashboardScope {
  actorUserId: string;
  isSuperAdmin: boolean;
  scopeType: DashboardScopeType;
  businessIds: string[];
  outletIds: string[];
  authorizedOutlets: AuthorizedOutletSummary[];
  currency: string;
  timezone: string;
  authorizationSignature: string;
}

export interface ResolvedDateRange {
  period: DashboardPeriodPreset;
  timezone: string;
  startDate: Date;
  endDate: Date;
  startLocalDate: string;
  endLocalDate: string;
  dayCount: number;
  localDates: string[];
  previousStartDate: Date;
  previousEndDate: Date;
  previousStartLocalDate: string;
  previousEndLocalDate: string;
}
