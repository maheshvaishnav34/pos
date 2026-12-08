import type {
  BusinessStatus,
  OutletStatus,
  RoleScope,
  UserStatus,
} from '../../generated/prisma/enums.js';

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

export interface JwtAccessPayload {
  sub: string;
  jti: string;
  type: 'access';
  pwdUpdatedAt?: number;
  iat?: number;
  exp?: number;
}

export interface JwtRefreshPayload {
  sub: string;
  jti: string;
  familyId: string;
  type: 'refresh';
  iat?: number;
  exp?: number;
}
