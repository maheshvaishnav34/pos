import type { BusinessStatus } from './auth.types.js';

export interface Business {
  id: string;
  businessName: string;
  legalName: string | null;
  businessCode: string;
  businessType: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  logo: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postalCode: string | null;
  taxRegistrationNumber: string | null;
  status: BusinessStatus;
  isActive: boolean;
  outletsCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessSettings {
  id: string;
  businessId: string;
  displayName: string | null;
  logo: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  website: string | null;
  registeredAddress: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postalCode: string | null;
  defaultCurrency: string;
  timezone: string;
  taxRegistrationNumber: string | null;
  taxRegistrationLabel: string | null;
  preferences: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessUserAssignment {
  id: string;
  businessId: string;
  userId: string;
  isOwner: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessUserRemovalResult {
  removed: true;
  businessId: string;
  userId: string;
}
