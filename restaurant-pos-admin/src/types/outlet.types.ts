import type { BusinessStatus, OutletOperationalStatus, OutletStatus } from './auth.types.js';

export interface OutletBusinessRef {
  id: string;
  businessName: string;
  businessCode: string;
  status: BusinessStatus;
}

export interface Outlet {
  id: string;
  businessId: string;
  outletName: string;
  outletCode: string;
  outletType: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postalCode: string | null;
  gstin: string | null;
  openingTime: string | null;
  closingTime: string | null;
  timezone: string | null;
  status: OutletStatus;
  isActive: boolean;
  business?: OutletBusinessRef;
  createdAt: string;
  updatedAt: string;
}

export interface OutletSettings {
  id: string;
  outletId: string;
  contactEmail: string | null;
  contactPhone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postalCode: string | null;
  openingTime: string | null;
  closingTime: string | null;
  timezone: string;
  gstin: string | null;
  receiptFooter: string | null;
  operationalStatus: OutletOperationalStatus;
  preferences: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface OutletUserAssignment {
  id: string;
  outletId: string;
  userId: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OutletUserRemovalResult {
  removed: true;
  outletId: string;
  userId: string;
}

export interface UserOutletItem {
  outletId: string;
  businessId: string;
  outletName: string;
  outletCode: string;
  status: OutletStatus;
  assignmentActive: boolean;
  city: string | null;
}

export interface UserOutletsListResult {
  userId: string;
  outlets: UserOutletItem[];
}
