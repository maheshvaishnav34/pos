export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
export type RoleScope = 'PLATFORM' | 'BUSINESS' | 'OUTLET';
export type BusinessStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
export type OutletStatus = 'ACTIVE' | 'INACTIVE' | 'CLOSED';
export type OutletOperationalStatus = 'OPEN' | 'PAUSED' | 'CLOSED';

export interface AuthenticatedRoleSummary {
  id: string;
  code: string;
  name: string;
  scope: RoleScope;
  hierarchyLevel: number;
  businessId: string | null;
  outletId: string | null;
}

export interface AuthenticatedBusinessSummary {
  businessId: string;
  isOwner: boolean;
  isActive: boolean;
  businessIsActive?: boolean;
  businessStatus?: BusinessStatus;
}

export interface AuthenticatedOutletSummary {
  outletId: string;
  businessId: string;
  isActive: boolean;
  outletIsActive?: boolean;
  outletStatus?: OutletStatus;
}

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  username: string;
  phone: string | null;
  status: UserStatus;
  isSuperAdmin: boolean;
  highestHierarchyLevel: number;
  roles: AuthenticatedRoleSummary[];
  permissions: string[];
  businesses: AuthenticatedBusinessSummary[];
  outlets: AuthenticatedOutletSummary[];
}

export interface LoginRequest {
  identifier: string;
  password: string;
}

export interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresInSeconds: number;
  user: AuthenticatedUser;
}

export interface ForgotPasswordResponse {
  accepted: boolean;
  message: string;
}
