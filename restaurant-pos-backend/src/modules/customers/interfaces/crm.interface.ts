import type {
  ConsentChannel,
  CouponType,
  CustomerStatus,
  FeedbackRating,
  FeedbackStatus,
  LoyaltyTxType,
} from '../../../generated/prisma/client.js';

export type ConsentSummaryMap = Record<ConsentChannel, boolean>;

export interface CustomerConsentSnapshot {
  channel: ConsentChannel;
  isGranted: boolean;
  grantedAt: Date | null;
  revokedAt: Date | null;
  consentSource: string | null;
}

export interface CustomerProfileView {
  id: string;
  businessId: string;
  name: string;
  phone: string;
  email: string | null;
  dateOfBirth: Date | null;
  anniversary: Date | null;
  status: CustomerStatus;
  loyaltyPoints: string;
  loyaltyTier: string | null;
  totalVisits: number;
  totalSpend: string;
  lastVisitAt: Date | null;
  firstVisitAt: Date | null;
  referredById: string | null;
  referralCode: string;
  notes: string | null;
  channelConsents: ConsentSummaryMap;
  consents: CustomerConsentSnapshot[];
  createdAt: Date;
  updatedAt: Date;
}

export interface LoyaltyTransactionView {
  id: string;
  customerId: string;
  outletId: string;
  txType: LoyaltyTxType;
  points: string;
  orderId: string | null;
  referenceType: string | null;
  referenceId: string | null;
  notes: string | null;
  expiresAt: Date | null;
  createdById: string | null;
  createdAt: Date;
}

export interface CouponValidationResult {
  valid: boolean;
  reason: string | null;
  couponId: string | null;
  code: string;
  name: string | null;
  couponType: CouponType | null;
  discountValue: string | null;
  discountAmount: string;
}

export interface FeedbackTicketView {
  id: string;
  businessId: string;
  outletId: string;
  customerId: string | null;
  orderId: string | null;
  rating: FeedbackRating;
  comment: string | null;
  status: FeedbackStatus;
  source: string;
  respondedById: string | null;
  responseNotes: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
