export type CustomerStatus = 'ACTIVE' | 'INACTIVE' | 'BLACKLISTED';
export type ConsentChannel = 'SMS' | 'EMAIL' | 'WHATSAPP' | 'PUSH' | 'MARKETING';
export type LoyaltyTxType = 'EARN' | 'REDEEM' | 'EXPIRY' | 'ADJUSTMENT' | 'REFERRAL_BONUS';
export type CouponType = 'PERCENTAGE' | 'FLAT_AMOUNT' | 'FREE_ITEM' | 'BUY_X_GET_Y';
export type FeedbackStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED' | 'CLOSED';
export type FeedbackRating = 'ONE' | 'TWO' | 'THREE' | 'FOUR' | 'FIVE';

export interface CustomerConsentSnapshot {
  channel: ConsentChannel;
  isGranted: boolean;
  grantedAt: string | null;
  revokedAt: string | null;
  consentSource: string | null;
}

export interface CustomerProfile {
  id: string;
  businessId: string;
  name: string;
  phone: string;
  email: string | null;
  dateOfBirth: string | null;
  anniversary: string | null;
  status: CustomerStatus;
  loyaltyPoints: string;
  loyaltyTier: string | null;
  totalVisits: number;
  totalSpend: string;
  lastVisitAt: string | null;
  firstVisitAt: string | null;
  referralCode: string;
  notes: string | null;
  channelConsents: Record<ConsentChannel, boolean>;
  consents: CustomerConsentSnapshot[];
  createdAt: string;
}

export interface LoyaltyTier {
  id: string;
  businessId: string;
  name: string;
  minimumPoints: string;
  multiplier: string;
  benefits: Record<string, unknown> | null;
  isDefault: boolean;
  createdAt: string;
}

export interface LoyaltyLedgerEntry {
  id: string;
  customerId: string;
  outletId: string;
  txType: LoyaltyTxType;
  points: string;
  notes: string | null;
  createdAt: string;
}

export interface CustomerLoyaltyResponse {
  customerId: string;
  loyaltyPoints: string;
  loyaltyTier: string | null;
  ledger: LoyaltyLedgerEntry[];
  total: number;
  page: number;
  limit: number;
}

export interface CouponRecord {
  id: string;
  businessId: string;
  code: string;
  name: string;
  description: string | null;
  couponType: CouponType;
  discountValue: string;
  minimumOrderAmount: string | null;
  maximumDiscountAmount: string | null;
  usageLimit: number | null;
  perCustomerLimit: number;
  usageCount: number;
  isActive: boolean;
  validFrom: string;
  validTo: string;
  createdAt: string;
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

export interface FeedbackTicket {
  id: string;
  businessId: string;
  outletId: string;
  customerId: string | null;
  orderId: string | null;
  rating: FeedbackRating;
  comment: string | null;
  status: FeedbackStatus;
  source: string;
  responseNotes: string | null;
  resolvedAt: string | null;
  createdAt: string;
  customer?: { id: string; name: string; phone: string } | null;
}
