import type { Prisma, SubscriptionStatus } from '../../../generated/prisma/client.js';

export interface SubscriptionPlanView {
  id: string;
  name: string;
  code: string;
  description: string | null;
  maxOutlets: number;
  maxUsers: number;
  features: Prisma.JsonValue;
  monthlyPrice: string;
  annualPrice: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface BusinessSubscriptionView {
  id: string;
  businessId: string;
  planId: string;
  status: SubscriptionStatus;
  trialEndsAt: Date | null;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  cancelledAt: Date | null;
  cancelReason: string | null;
  plan?: SubscriptionPlanView;
  business?: { id: string; name: string; code: string };
  createdAt: Date;
  updatedAt: Date;
}
