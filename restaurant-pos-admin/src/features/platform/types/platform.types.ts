import type { AppNotification, NotificationChannel } from '@/stores/notifications.store.js';

export type SubscriptionStatus = 'ACTIVE' | 'TRIAL' | 'SUSPENDED' | 'CANCELLED';

export interface NotificationInboxResponse {
  items: AppNotification[];
  total: number;
  unreadCount: number;
  page: number;
  limit: number;
}

export interface BroadcastNotificationPayload {
  type?: string;
  title: string;
  body: string;
  channel?: NotificationChannel;
  metadata?: Record<string, unknown>;
}

export interface ConsolidatedOutletSalesItem {
  outletId: string;
  outletName: string;
  ordersCount: number;
  netSales: string;
}

export interface ConsolidatedSalesReport {
  totalOrders: number;
  grossSales: string;
  totalDiscounts: string;
  totalTax: string;
  serviceCharge: string;
  netSales: string;
  averageOrderValue: string;
  byOutlet: ConsolidatedOutletSalesItem[];
  cached?: boolean;
}

export interface ConsolidatedOrdersReport {
  totalOrders: number;
  byStatus?: Record<string, number> | Array<{ status: string; count: number }>;
  byOrderType?: Record<string, number> | Array<{ orderType: string; count: number }>;
  byOutlet?: Array<{
    outletId: string;
    outletName: string;
    ordersCount?: number;
    orderCount?: number;
  }>;
  cached?: boolean;
}

export interface ConsolidatedPaymentsReport {
  totalCollected: string;
  totalRefunded?: string;
  byMethod?:
    Record<string, string | number> | Array<{ method: string; amount: string; count?: number }>;
  byOutlet?: Array<{ outletId: string; outletName: string; collected: string }>;
  cached?: boolean;
}

export interface ConsolidatedInventoryReport {
  totalIngredients?: number;
  lowStockCount?: number;
  outOfStockCount?: number;
  unacknowledgedAlerts?: number;
  totalStockValue?: string;
  byOutlet?: Array<{
    outletId: string;
    outletName: string;
    lowStockCount?: number;
    unacknowledgedAlerts?: number;
  }>;
  cached?: boolean;
}

export interface ConsolidatedStaffReport {
  totalStaff?: number;
  activeStaff?: number;
  totalWorkMinutes?: number;
  byOutlet?: Array<{
    outletId: string;
    outletName: string;
    staffCount?: number;
    workMinutes?: number;
  }>;
  cached?: boolean;
}

export interface OutletComparisonItem {
  outletId: string;
  outletName: string;
  outletCode: string;
  orderCount: number;
  completedOrdersCount: number;
  netSales: string;
  averageOrderValue: string;
  paymentsCollected: string;
  refundsCompleted: string;
  unacknowledgedAlerts: number;
  attendanceWorkMinutes: number;
}

export interface ConsolidatedOutletComparisonReport {
  outlets: OutletComparisonItem[];
  cached?: boolean;
}

export interface PlatformSubscriptionPlan {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  maxOutlets: number;
  maxUsers: number;
  features: Record<string, unknown>;
  monthlyPrice: string;
  annualPrice: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface UpsertSubscriptionPlanPayload {
  name: string;
  code: string;
  description?: string;
  maxOutlets: number;
  maxUsers: number;
  features: Record<string, unknown>;
  monthlyPrice: string;
  annualPrice: string;
  isActive?: boolean;
}

export interface TenantSubscriptionRecord {
  id: string;
  businessId: string;
  planId: string;
  status: SubscriptionStatus;
  trialEndsAt?: string | null;
  currentPeriodStart?: string | null;
  currentPeriodEnd?: string | null;
  plan?: PlatformSubscriptionPlan;
  business?: {
    id: string;
    name: string;
    businessCode: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface PlatformBusinessRecord {
  id: string;
  name: string;
  businessCode: string;
  legalName?: string | null;
  gstin?: string | null;
  email?: string | null;
  phone?: string | null;
  isActive: boolean;
  isSuspended?: boolean;
  suspendedAt?: string | null;
  suspensionReason?: string | null;
  createdAt: string;
  _count?: {
    outlets: number;
    businessUsers: number;
  };
  subscription?: TenantSubscriptionRecord | null;
}

export interface PlatformSystemHealth {
  status?: string;
  timestamp?: string;
  uptime?: number;
  database?: { status?: string } | string;
  redis?: { status?: string } | string;
  counts?: {
    businesses?: number;
    outlets?: number;
    users?: number;
    activeSubscriptions?: number;
  };
}

export interface PlatformAuditLog {
  id: string;
  businessId?: string | null;
  userId?: string | null;
  action: string;
  entity?: string | null;
  entityId?: string | null;
  ipAddress?: string | null;
  metadata?: unknown;
  createdAt: string;
  user?: {
    id: string;
    name: string;
    email: string;
  } | null;
  business?: {
    id: string;
    name: string;
    businessCode: string;
  } | null;
}

export interface SubscriptionLimitEventDetail {
  message: string;
  limitType?: string;
  currentUsage?: number;
  limit?: number;
}
