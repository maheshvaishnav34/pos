import type { RoleScope, UserStatus } from './auth.types.js';

export interface Permission {
  id: string;
  code: string;
  name: string;
  module: string;
  description: string | null;
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Role {
  id: string;
  code: string;
  name: string;
  description: string | null;
  scope: RoleScope;
  hierarchyLevel: number;
  isSystem: boolean;
  isActive: boolean;
  permissions: Permission[];
  createdAt: string;
  updatedAt: string;
}

export interface UserBusinessMembership {
  businessId: string;
  businessName: string;
  businessCode: string;
  isOwner: boolean;
  isActive: boolean;
}

export interface UserOutletAssignment {
  outletId: string;
  businessId: string;
  outletName: string;
  outletCode: string;
  isActive: boolean;
}

export interface UserAssignedRole {
  roleId: string;
  code: string;
  name: string;
  scope: RoleScope;
  hierarchyLevel: number;
  businessId: string | null;
  outletId: string | null;
}

export interface User {
  id: string;
  name: string;
  email: string;
  username: string;
  phone: string | null;
  status: UserStatus;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  businesses: UserBusinessMembership[];
  outlets: UserOutletAssignment[];
  roles: UserAssignedRole[];
}
