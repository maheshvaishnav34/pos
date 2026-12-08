import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createGlobalValidationPipe } from '../src/common/pipes/validation.pipe.js';
import { hashPassword } from '../src/common/utils/crypto.util.js';
import { appConfig, type AppConfig } from '../src/config/app.config.js';
import { setupSwagger } from '../src/config/swagger.config.js';
import { PrismaService } from '../src/database/prisma.service.js';
import {
  BusinessStatus,
  OutletOperationalStatus,
  OutletStatus,
  RoleScope,
  UserStatus,
} from '../src/generated/prisma/enums.js';
import {
  SYSTEM_PERMISSIONS_CATALOG,
  SYSTEM_ROLES_CATALOG,
} from '../src/modules/roles/constants/rbac-catalog.js';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.PORT = '3000';
  process.env.DATABASE_URL =
    'postgresql://test_user:test_pass@localhost:5432/test_db?schema=public';
  process.env.REDIS_HOST = 'localhost';
  process.env.REDIS_PORT = '6379';
  process.env.JWT_SECRET = 'test-access-secret-key-at-least-32-chars';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-at-least-32-chars';
  process.env.FRONTEND_URL = 'http://localhost:3001';
  process.env.SWAGGER_ENABLED = 'true';
  process.env.THROTTLE_LIMIT = '500';
});

import { AppModule } from '../src/app.module.js';

interface DbBusiness {
  id: string;
  name: string;
  legalName: string | null;
  code: string;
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
  createdAt: Date;
  updatedAt: Date;
}

interface DbBusinessSettings {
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
  preferences: unknown;
  createdAt: Date;
  updatedAt: Date;
}

interface DbOutlet {
  id: string;
  businessId: string;
  name: string;
  code: string;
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
  createdAt: Date;
  updatedAt: Date;
}

interface DbOutletSettings {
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
  preferences: unknown;
  createdAt: Date;
  updatedAt: Date;
}

interface DbUser {
  id: string;
  name: string;
  email: string;
  username: string;
  phone: string | null;
  passwordHash: string;
  status: UserStatus;
  lastLoginAt: Date | null;
  passwordChangedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface DbRole {
  id: string;
  code: string;
  name: string;
  description: string | null;
  scope: RoleScope;
  hierarchyLevel: number;
  isSystem: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface DbPermission {
  id: string;
  code: string;
  name: string;
  module: string;
  description: string | null;
  isSystem: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface DbRolePermission {
  id: string;
  roleId: string;
  permissionId: string;
  createdAt: Date;
  updatedAt: Date;
}

interface DbBusinessUser {
  id: string;
  userId: string;
  businessId: string;
  isOwner: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface DbUserRole {
  id: string;
  userId: string;
  roleId: string;
  businessId: string | null;
  outletId: string | null;
  assignedById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface DbUserOutletAccess {
  id: string;
  userId: string;
  outletId: string;
  isActive: boolean;
  assignedById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface DbRefreshToken {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedByTokenId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Date;
  updatedAt: Date;
}

class InMemoryTenantStore {
  businesses: DbBusiness[] = [];
  businessSettings: DbBusinessSettings[] = [];
  outlets: DbOutlet[] = [];
  outletSettings: DbOutletSettings[] = [];
  users: DbUser[] = [];
  roles: DbRole[] = [];
  permissions: DbPermission[] = [];
  rolePermissions: DbRolePermission[] = [];
  businessUsers: DbBusinessUser[] = [];
  userRoles: DbUserRole[] = [];
  userOutletAccess: DbUserOutletAccess[] = [];
  refreshTokens: DbRefreshToken[] = [];

  private hydrateBusiness(b: DbBusiness) {
    return {
      ...b,
      settings: this.businessSettings.find((s) => s.businessId === b.id) ?? null,
      _count: {
        outlets: this.outlets.filter((o) => o.businessId === b.id).length,
      },
    };
  }

  private hydrateOutlet(o: DbOutlet) {
    return {
      ...o,
      business: this.businesses.find((b) => b.id === o.businessId)!,
      settings: this.outletSettings.find((s) => s.outletId === o.id) ?? null,
    };
  }

  private hydrateUser(u: DbUser) {
    return {
      ...u,
      businessUsers: this.businessUsers
        .filter((bu) => bu.userId === u.id)
        .map((bu) => ({
          ...bu,
          business: this.businesses.find((b) => b.id === bu.businessId)!,
        })),
      outletAccesses: this.userOutletAccess
        .filter((oa) => oa.userId === u.id)
        .map((oa) => ({
          ...oa,
          outlet: this.outlets.find((o) => o.id === oa.outletId)!,
        })),
      userRoles: this.userRoles
        .filter((ur) => ur.userId === u.id)
        .map((ur) => {
          const role = this.roles.find((r) => r.id === ur.roleId)!;
          return {
            ...ur,
            role: {
              ...role,
              rolePermissions: this.rolePermissions
                .filter((rp) => rp.roleId === role.id)
                .map((rp) => ({
                  ...rp,
                  permission: this.permissions.find((p) => p.id === rp.permissionId)!,
                })),
            },
          };
        }),
    };
  }

  private matchesStringFilter(actual: string | null, filter: unknown): boolean {
    if (typeof filter === 'string') {
      return actual === filter;
    }
    if (filter && typeof filter === 'object') {
      const f = filter as { contains?: string; equals?: string };
      if (f.contains !== undefined) {
        return Boolean(actual && actual.toLowerCase().includes(f.contains.toLowerCase()));
      }
      if (f.equals !== undefined) {
        return Boolean(actual && actual.toLowerCase() === f.equals.toLowerCase());
      }
    }
    return true;
  }

  private matchesBusinessWhere(b: DbBusiness, where: Record<string, unknown> | undefined): boolean {
    if (!where) return true;
    if (Array.isArray(where.AND)) {
      return where.AND.every((c) => this.matchesBusinessWhere(b, c as Record<string, unknown>));
    }
    if (Array.isArray(where.OR)) {
      return where.OR.some((c) => this.matchesBusinessWhere(b, c as Record<string, unknown>));
    }
    if (
      where.id &&
      typeof where.id === 'object' &&
      Array.isArray((where.id as { in?: string[] }).in)
    ) {
      if (!(where.id as { in: string[] }).in.includes(b.id)) return false;
    }
    if (where.status && b.status !== where.status) return false;
    if (where.isActive !== undefined && b.isActive !== where.isActive) return false;
    if (where.name !== undefined && !this.matchesStringFilter(b.name, where.name)) return false;
    if (where.legalName !== undefined && !this.matchesStringFilter(b.legalName, where.legalName))
      return false;
    if (where.code !== undefined && !this.matchesStringFilter(b.code, where.code)) return false;
    if (where.email !== undefined && !this.matchesStringFilter(b.email, where.email)) return false;
    if (
      where.businessType !== undefined &&
      !this.matchesStringFilter(b.businessType, where.businessType)
    )
      return false;
    if (where.city !== undefined && !this.matchesStringFilter(b.city, where.city)) return false;
    if (where.country !== undefined && !this.matchesStringFilter(b.country, where.country))
      return false;
    return true;
  }

  private matchesOutletWhere(o: DbOutlet, where: Record<string, unknown> | undefined): boolean {
    if (!where) return true;
    if (Array.isArray(where.AND)) {
      return where.AND.every((c) => this.matchesOutletWhere(o, c as Record<string, unknown>));
    }
    if (Array.isArray(where.OR)) {
      return where.OR.some((c) => this.matchesOutletWhere(o, c as Record<string, unknown>));
    }
    if (
      where.id &&
      typeof where.id === 'object' &&
      Array.isArray((where.id as { in?: string[] }).in)
    ) {
      if (!(where.id as { in: string[] }).in.includes(o.id)) return false;
    }
    if (typeof where.businessId === 'string' && o.businessId !== where.businessId) return false;
    if (
      where.businessId &&
      typeof where.businessId === 'object' &&
      Array.isArray((where.businessId as { in?: string[] }).in)
    ) {
      if (!(where.businessId as { in: string[] }).in.includes(o.businessId)) return false;
    }
    if (where.status && o.status !== where.status) return false;
    if (where.isActive !== undefined && o.isActive !== where.isActive) return false;
    if (where.name !== undefined && !this.matchesStringFilter(o.name, where.name)) return false;
    if (where.code !== undefined && !this.matchesStringFilter(o.code, where.code)) return false;
    if (where.email !== undefined && !this.matchesStringFilter(o.email, where.email)) return false;
    if (where.outletType !== undefined && !this.matchesStringFilter(o.outletType, where.outletType))
      return false;
    if (where.city !== undefined && !this.matchesStringFilter(o.city, where.city)) return false;
    if (where.gstin !== undefined && !this.matchesStringFilter(o.gstin, where.gstin)) return false;
    return true;
  }

  private matchesUserWhere(u: DbUser, where: Record<string, unknown> | undefined): boolean {
    if (!where) return true;
    if (Array.isArray(where.AND)) {
      return where.AND.every((c) => this.matchesUserWhere(u, c as Record<string, unknown>));
    }
    if (Array.isArray(where.OR)) {
      return where.OR.some((c) => this.matchesUserWhere(u, c as Record<string, unknown>));
    }
    if (where.status && u.status !== where.status) return false;
    if (typeof where.email === 'string' && u.email !== where.email) return false;
    if (typeof where.username === 'string' && u.username !== where.username) return false;
    if (where.name !== undefined && !this.matchesStringFilter(u.name, where.name)) return false;
    if (where.email !== undefined && typeof where.email === 'object') {
      if (!this.matchesStringFilter(u.email, where.email)) return false;
    }
    if (where.username !== undefined && typeof where.username === 'object') {
      if (!this.matchesStringFilter(u.username, where.username)) return false;
    }
    if (where.businessUsers && typeof where.businessUsers === 'object') {
      const some = (where.businessUsers as { some: Record<string, unknown> }).some;
      const matches = this.businessUsers.some((bu) => {
        if (bu.userId !== u.id) return false;
        if (some.isActive !== undefined && bu.isActive !== some.isActive) return false;
        if (typeof some.businessId === 'string' && bu.businessId !== some.businessId) return false;
        if (
          some.businessId &&
          typeof some.businessId === 'object' &&
          Array.isArray((some.businessId as { in?: string[] }).in)
        ) {
          if (!(some.businessId as { in: string[] }).in.includes(bu.businessId)) return false;
        }
        return true;
      });
      if (!matches) return false;
    }
    if (where.outletAccesses && typeof where.outletAccesses === 'object') {
      const some = (where.outletAccesses as { some: Record<string, unknown> }).some;
      const matches = this.userOutletAccess.some((oa) => {
        if (oa.userId !== u.id) return false;
        if (some.isActive !== undefined && oa.isActive !== some.isActive) return false;
        if (typeof some.outletId === 'string' && oa.outletId !== some.outletId) return false;
        if (
          some.outletId &&
          typeof some.outletId === 'object' &&
          Array.isArray((some.outletId as { in?: string[] }).in)
        ) {
          if (!(some.outletId as { in: string[] }).in.includes(oa.outletId)) return false;
        }
        return true;
      });
      if (!matches) return false;
    }
    return true;
  }

  asPrismaService() {
    const txClient = {
      checkHealth: vi.fn().mockResolvedValue({ status: 'up', responseTimeMs: 1.0 }),
      onModuleInit: vi.fn(),
      onModuleDestroy: vi.fn(),
      business: {
        findUnique: ({ where }: { where: { id?: string; code?: string } }) => {
          const found = this.businesses.find(
            (b) => (where.id && b.id === where.id) || (where.code && b.code === where.code),
          );
          return Promise.resolve(found ? this.hydrateBusiness(found) : null);
        },
        findMany: ({
          where,
          skip = 0,
          take = 50,
        }: {
          where?: Record<string, unknown>;
          skip?: number;
          take?: number;
        } = {}) =>
          Promise.resolve(
            this.businesses
              .filter((b) => this.matchesBusinessWhere(b, where))
              .slice(skip, skip + take)
              .map((b) => this.hydrateBusiness(b)),
          ),
        count: ({ where }: { where?: Record<string, unknown> } = {}) =>
          Promise.resolve(
            this.businesses.filter((b) => this.matchesBusinessWhere(b, where)).length,
          ),
        create: ({ data }: { data: Partial<DbBusiness> & { name: string; code: string } }) => {
          const now = new Date();
          const created: DbBusiness = {
            id: data.id ?? randomUUID(),
            name: data.name,
            legalName: data.legalName ?? null,
            code: data.code,
            businessType: data.businessType ?? null,
            email: data.email ?? null,
            phone: data.phone ?? null,
            website: data.website ?? null,
            logo: data.logo ?? null,
            address: data.address ?? null,
            city: data.city ?? null,
            state: data.state ?? null,
            country: data.country ?? null,
            postalCode: data.postalCode ?? null,
            taxRegistrationNumber: data.taxRegistrationNumber ?? null,
            status: data.status ?? BusinessStatus.ACTIVE,
            isActive: data.isActive ?? true,
            createdAt: now,
            updatedAt: now,
          };
          this.businesses.push(created);
          return Promise.resolve(this.hydrateBusiness(created));
        },
        update: ({ where, data }: { where: { id: string }; data: Partial<DbBusiness> }) => {
          const b = this.businesses.find((item) => item.id === where.id);
          if (!b) throw new Error('Business not found');
          Object.assign(b, data, { updatedAt: new Date() });
          return Promise.resolve(this.hydrateBusiness(b));
        },
      },
      businessSettings: {
        create: ({ data }: { data: Partial<DbBusinessSettings> & { businessId: string } }) => {
          const now = new Date();
          const created: DbBusinessSettings = {
            id: randomUUID(),
            businessId: data.businessId,
            displayName: data.displayName ?? null,
            logo: data.logo ?? null,
            contactEmail: data.contactEmail ?? null,
            contactPhone: data.contactPhone ?? null,
            website: data.website ?? null,
            registeredAddress: data.registeredAddress ?? null,
            city: data.city ?? null,
            state: data.state ?? null,
            country: data.country ?? null,
            postalCode: data.postalCode ?? null,
            defaultCurrency: data.defaultCurrency ?? 'INR',
            timezone: data.timezone ?? 'Asia/Kolkata',
            taxRegistrationNumber: data.taxRegistrationNumber ?? null,
            taxRegistrationLabel: data.taxRegistrationLabel ?? null,
            preferences: data.preferences ?? null,
            createdAt: now,
            updatedAt: now,
          };
          this.businessSettings.push(created);
          return Promise.resolve(created);
        },
        upsert: ({
          where,
          update,
          create,
        }: {
          where: { businessId: string };
          update: Partial<DbBusinessSettings>;
          create: Partial<DbBusinessSettings> & { businessId: string };
        }) => {
          const existing = this.businessSettings.find((s) => s.businessId === where.businessId);
          if (existing) {
            Object.assign(existing, update, { updatedAt: new Date() });
            return Promise.resolve(existing);
          }
          return txClient.businessSettings.create({ data: create });
        },
      },
      outlet: {
        findUnique: ({
          where,
        }: {
          where: { id?: string; businessId_code?: { businessId: string; code: string } };
        }) => {
          const found = this.outlets.find(
            (o) =>
              (where.id && o.id === where.id) ||
              (where.businessId_code &&
                o.businessId === where.businessId_code.businessId &&
                o.code === where.businessId_code.code),
          );
          return Promise.resolve(found ? this.hydrateOutlet(found) : null);
        },
        findMany: ({
          where,
          skip = 0,
          take = 50,
        }: {
          where?: Record<string, unknown>;
          skip?: number;
          take?: number;
        } = {}) =>
          Promise.resolve(
            this.outlets
              .filter((o) => this.matchesOutletWhere(o, where))
              .slice(skip, skip + take)
              .map((o) => this.hydrateOutlet(o)),
          ),
        count: ({ where }: { where?: Record<string, unknown> } = {}) =>
          Promise.resolve(this.outlets.filter((o) => this.matchesOutletWhere(o, where)).length),
        create: ({
          data,
        }: {
          data: Partial<DbOutlet> & { businessId: string; name: string; code: string };
        }) => {
          const now = new Date();
          const created: DbOutlet = {
            id: data.id ?? randomUUID(),
            businessId: data.businessId,
            name: data.name,
            code: data.code,
            outletType: data.outletType ?? null,
            email: data.email ?? null,
            phone: data.phone ?? null,
            address: data.address ?? null,
            city: data.city ?? null,
            state: data.state ?? null,
            country: data.country ?? null,
            postalCode: data.postalCode ?? null,
            gstin: data.gstin ?? null,
            openingTime: data.openingTime ?? null,
            closingTime: data.closingTime ?? null,
            timezone: data.timezone ?? null,
            status: data.status ?? OutletStatus.ACTIVE,
            isActive: data.isActive ?? true,
            createdAt: now,
            updatedAt: now,
          };
          this.outlets.push(created);
          return Promise.resolve(this.hydrateOutlet(created));
        },
        update: ({ where, data }: { where: { id: string }; data: Partial<DbOutlet> }) => {
          const o = this.outlets.find((item) => item.id === where.id);
          if (!o) throw new Error('Outlet not found');
          Object.assign(o, data, { updatedAt: new Date() });
          return Promise.resolve(this.hydrateOutlet(o));
        },
      },
      outletSettings: {
        create: ({ data }: { data: Partial<DbOutletSettings> & { outletId: string } }) => {
          const now = new Date();
          const created: DbOutletSettings = {
            id: randomUUID(),
            outletId: data.outletId,
            contactEmail: data.contactEmail ?? null,
            contactPhone: data.contactPhone ?? null,
            address: data.address ?? null,
            city: data.city ?? null,
            state: data.state ?? null,
            country: data.country ?? null,
            postalCode: data.postalCode ?? null,
            openingTime: data.openingTime ?? null,
            closingTime: data.closingTime ?? null,
            timezone: data.timezone ?? 'Asia/Kolkata',
            gstin: data.gstin ?? null,
            receiptFooter: data.receiptFooter ?? null,
            operationalStatus: data.operationalStatus ?? OutletOperationalStatus.OPEN,
            preferences: data.preferences ?? null,
            createdAt: now,
            updatedAt: now,
          };
          this.outletSettings.push(created);
          return Promise.resolve(created);
        },
        upsert: ({
          where,
          update,
          create,
        }: {
          where: { outletId: string };
          update: Partial<DbOutletSettings>;
          create: Partial<DbOutletSettings> & { outletId: string };
        }) => {
          const existing = this.outletSettings.find((s) => s.outletId === where.outletId);
          if (existing) {
            Object.assign(existing, update, { updatedAt: new Date() });
            return Promise.resolve(existing);
          }
          return txClient.outletSettings.create({ data: create });
        },
      },
      user: {
        findUnique: ({ where }: { where: { id?: string; email?: string; username?: string } }) => {
          const found = this.users.find(
            (u) =>
              (where.id && u.id === where.id) ||
              (where.email && u.email === where.email) ||
              (where.username && u.username === where.username),
          );
          return Promise.resolve(found ? this.hydrateUser(found) : null);
        },
        findFirst: ({ where }: { where: Record<string, unknown> }) => {
          const found = this.users.find((u) => this.matchesUserWhere(u, where));
          return Promise.resolve(found ? this.hydrateUser(found) : null);
        },
        findMany: ({
          where,
          skip = 0,
          take = 50,
        }: {
          where?: Record<string, unknown>;
          skip?: number;
          take?: number;
        } = {}) =>
          Promise.resolve(
            this.users
              .filter((u) => this.matchesUserWhere(u, where))
              .slice(skip, skip + take)
              .map((u) => this.hydrateUser(u)),
          ),
        count: ({ where }: { where?: Record<string, unknown> } = {}) =>
          Promise.resolve(this.users.filter((u) => this.matchesUserWhere(u, where)).length),
        update: ({ where, data }: { where: { id: string }; data: Partial<DbUser> }) => {
          const u = this.users.find((item) => item.id === where.id);
          if (!u) throw new Error('User not found');
          Object.assign(u, data, { updatedAt: new Date() });
          return Promise.resolve(this.hydrateUser(u));
        },
      },
      businessUser: {
        create: ({
          data,
        }: {
          data: { userId: string; businessId: string; isOwner?: boolean; isActive?: boolean };
        }) => {
          const now = new Date();
          const created: DbBusinessUser = {
            id: randomUUID(),
            userId: data.userId,
            businessId: data.businessId,
            isOwner: data.isOwner ?? false,
            isActive: data.isActive ?? true,
            createdAt: now,
            updatedAt: now,
          };
          this.businessUsers.push(created);
          return Promise.resolve(created);
        },
        findUnique: ({
          where,
        }: {
          where: { userId_businessId: { userId: string; businessId: string } };
        }) => {
          const found = this.businessUsers.find(
            (bu) =>
              bu.userId === where.userId_businessId.userId &&
              bu.businessId === where.userId_businessId.businessId,
          );
          return Promise.resolve(found ?? null);
        },
        count: ({
          where,
        }: {
          where: { businessId: string; isOwner?: boolean; isActive?: boolean };
        }) =>
          Promise.resolve(
            this.businessUsers.filter(
              (bu) =>
                bu.businessId === where.businessId &&
                (where.isOwner === undefined || bu.isOwner === where.isOwner) &&
                (where.isActive === undefined || bu.isActive === where.isActive),
            ).length,
          ),
        upsert: ({
          where,
          update,
          create,
        }: {
          where: { userId_businessId: { userId: string; businessId: string } };
          update: Partial<DbBusinessUser>;
          create: { userId: string; businessId: string; isOwner?: boolean; isActive?: boolean };
        }) => {
          const existing = this.businessUsers.find(
            (bu) =>
              bu.userId === where.userId_businessId.userId &&
              bu.businessId === where.userId_businessId.businessId,
          );
          if (existing) {
            Object.assign(existing, update, { updatedAt: new Date() });
            return Promise.resolve(existing);
          }
          return txClient.businessUser.create({ data: create });
        },
        delete: ({
          where,
        }: {
          where: { userId_businessId: { userId: string; businessId: string } };
        }) => {
          const idx = this.businessUsers.findIndex(
            (bu) =>
              bu.userId === where.userId_businessId.userId &&
              bu.businessId === where.userId_businessId.businessId,
          );
          if (idx === -1) throw new Error('BusinessUser not found');
          const [removed] = this.businessUsers.splice(idx, 1);
          return Promise.resolve(removed);
        },
      },
      userOutletAccess: {
        findUnique: ({
          where,
        }: {
          where: { userId_outletId: { userId: string; outletId: string } };
        }) => {
          const found = this.userOutletAccess.find(
            (oa) =>
              oa.userId === where.userId_outletId.userId &&
              oa.outletId === where.userId_outletId.outletId,
          );
          return Promise.resolve(found ?? null);
        },
        upsert: ({
          where,
          update,
          create,
        }: {
          where: { userId_outletId: { userId: string; outletId: string } };
          update: Partial<DbUserOutletAccess>;
          create: { userId: string; outletId: string; isActive?: boolean; assignedById?: string };
        }) => {
          const existing = this.userOutletAccess.find(
            (oa) =>
              oa.userId === where.userId_outletId.userId &&
              oa.outletId === where.userId_outletId.outletId,
          );
          if (existing) {
            Object.assign(existing, update, { updatedAt: new Date() });
            return Promise.resolve(existing);
          }
          const now = new Date();
          const created: DbUserOutletAccess = {
            id: randomUUID(),
            userId: create.userId,
            outletId: create.outletId,
            isActive: create.isActive ?? true,
            assignedById: create.assignedById ?? null,
            createdAt: now,
            updatedAt: now,
          };
          this.userOutletAccess.push(created);
          return Promise.resolve(created);
        },
        delete: ({
          where,
        }: {
          where: { userId_outletId: { userId: string; outletId: string } };
        }) => {
          const idx = this.userOutletAccess.findIndex(
            (oa) =>
              oa.userId === where.userId_outletId.userId &&
              oa.outletId === where.userId_outletId.outletId,
          );
          if (idx === -1) throw new Error('UserOutletAccess not found');
          const [removed] = this.userOutletAccess.splice(idx, 1);
          return Promise.resolve(removed);
        },
        deleteMany: ({ where }: { where: { userId: string; outlet?: { businessId: string } } }) => {
          this.userOutletAccess = this.userOutletAccess.filter((oa) => {
            if (oa.userId !== where.userId) return true;
            if (where.outlet?.businessId) {
              const o = this.outlets.find((item) => item.id === oa.outletId);
              return o?.businessId !== where.outlet.businessId;
            }
            return false;
          });
          return Promise.resolve({ count: 1 });
        },
      },
      userRole: {
        createMany: ({
          data,
        }: {
          data: Array<{
            userId: string;
            roleId: string;
            businessId: string | null;
            outletId: string | null;
            assignedById?: string;
          }>;
        }) => {
          const now = new Date();
          for (const item of data) {
            if (
              !this.userRoles.some(
                (ur) =>
                  ur.userId === item.userId &&
                  ur.roleId === item.roleId &&
                  ur.businessId === item.businessId &&
                  ur.outletId === item.outletId,
              )
            ) {
              this.userRoles.push({
                id: randomUUID(),
                userId: item.userId,
                roleId: item.roleId,
                businessId: item.businessId,
                outletId: item.outletId,
                assignedById: item.assignedById ?? null,
                createdAt: now,
                updatedAt: now,
              });
            }
          }
          return Promise.resolve({ count: data.length });
        },
        deleteMany: ({ where }: { where: { userId: string; businessId?: string } }) => {
          this.userRoles = this.userRoles.filter(
            (ur) => !(ur.userId === where.userId && ur.businessId === where.businessId),
          );
          return Promise.resolve({ count: 1 });
        },
      },
      refreshToken: {
        create: ({
          data,
        }: {
          data: {
            id?: string;
            userId: string;
            familyId: string;
            tokenHash: string;
            expiresAt: Date;
          };
        }) => {
          const now = new Date();
          const rt: DbRefreshToken = {
            id: data.id ?? randomUUID(),
            userId: data.userId,
            familyId: data.familyId,
            tokenHash: data.tokenHash,
            expiresAt: data.expiresAt,
            revokedAt: null,
            replacedByTokenId: null,
            ipAddress: null,
            userAgent: null,
            createdAt: now,
            updatedAt: now,
          };
          this.refreshTokens.push(rt);
          return Promise.resolve(rt);
        },
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: randomUUID() }),
      },
    };

    return {
      ...txClient,
      $transaction: async <T>(cb: (tx: typeof txClient) => Promise<T>): Promise<T> => cb(txClient),
    };
  }
}

describe('Business & Outlet Management, Settings, Assignments & Tenant Isolation (e2e)', () => {
  let app: INestApplication<App>;
  let store: InMemoryTenantStore;

  const businessAId = '11000000-0000-4000-8000-000000000001';
  const businessBId = '11000000-0000-4000-8000-000000000002';
  const outletA1Id = '22000000-0000-4000-8000-000000000001';
  const outletA2Id = '22000000-0000-4000-8000-000000000002';
  const outletB1Id = '22000000-0000-4000-8000-000000000003';

  const superAdminId = '33000000-0000-4000-8000-000000000001';
  const ownerAId = '33000000-0000-4000-8000-000000000002';
  const managerA1Id = '33000000-0000-4000-8000-000000000003';
  const cashierA1Id = '33000000-0000-4000-8000-000000000004';
  const ownerBId = '33000000-0000-4000-8000-000000000005';
  const staffAId = '33000000-0000-4000-8000-000000000006';

  let superAdminToken: string;
  let ownerAToken: string;
  let managerAToken: string;
  let cashierAToken: string;

  async function loginAs(identifier: string, ip: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ identifier, password: 'TestPass@123' })
      .expect(200);
    return (res.body as { data: { accessToken: string } }).data.accessToken;
  }

  beforeAll(async () => {
    store = new InMemoryTenantStore();
    const now = new Date();
    const permIdByCode = new Map<string, string>();
    const roleIdByCode = new Map<string, string>();

    store.businesses.push(
      {
        id: businessAId,
        name: 'Spice Garden Group',
        legalName: 'Spice Garden Hospitality Pvt Ltd',
        code: 'SPICE_A',
        businessType: 'RESTAURANT',
        email: 'ops@spice.test',
        phone: '+919900000001',
        website: 'https://spice.test',
        logo: null,
        address: '10 MG Road',
        city: 'Bengaluru',
        state: 'Karnataka',
        country: 'India',
        postalCode: '560001',
        taxRegistrationNumber: '29ABCDE1234F1Z5',
        status: BusinessStatus.ACTIVE,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: businessBId,
        name: 'Ocean Grill Group',
        legalName: 'Ocean Grill Foods LLP',
        code: 'OCEAN_B',
        businessType: 'CAFE',
        email: 'ops@ocean.test',
        phone: '+919900000002',
        website: 'https://ocean.test',
        logo: null,
        address: '22 Marine Drive',
        city: 'Mumbai',
        state: 'Maharashtra',
        country: 'India',
        postalCode: '400001',
        taxRegistrationNumber: '27XYZAB1234F1Z2',
        status: BusinessStatus.ACTIVE,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    );

    store.outlets.push(
      {
        id: outletA1Id,
        businessId: businessAId,
        name: 'Spice Garden Downtown',
        code: 'SG_01',
        outletType: 'DINE_IN',
        email: 'dt@spice.test',
        phone: '+918011111111',
        address: 'MG Road',
        city: 'Bengaluru',
        state: 'Karnataka',
        country: 'India',
        postalCode: '560001',
        gstin: '29ABCDE1234F1Z5',
        openingTime: '09:00',
        closingTime: '23:00',
        timezone: 'Asia/Kolkata',
        status: OutletStatus.ACTIVE,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: outletA2Id,
        businessId: businessAId,
        name: 'Spice Garden Airport',
        code: 'SG_02',
        outletType: 'QSR',
        email: 'ap@spice.test',
        phone: '+918022222222',
        address: 'KIAL Terminal',
        city: 'Bengaluru',
        state: 'Karnataka',
        country: 'India',
        postalCode: '560300',
        gstin: '29ABCDE1234F1Z5',
        openingTime: '06:00',
        closingTime: '23:30',
        timezone: 'Asia/Kolkata',
        status: OutletStatus.ACTIVE,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: outletB1Id,
        businessId: businessBId,
        name: 'Ocean Grill Pier',
        code: 'OG_01',
        outletType: 'DINE_IN',
        email: 'pier@ocean.test',
        phone: '+912211111111',
        address: 'Marine Drive',
        city: 'Mumbai',
        state: 'Maharashtra',
        country: 'India',
        postalCode: '400001',
        gstin: '27XYZAB1234F1Z2',
        openingTime: '11:00',
        closingTime: '23:59',
        timezone: 'Asia/Kolkata',
        status: OutletStatus.ACTIVE,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    );

    for (const perm of SYSTEM_PERMISSIONS_CATALOG) {
      const id = randomUUID();
      permIdByCode.set(perm.code, id);
      store.permissions.push({
        id,
        code: perm.code,
        name: perm.name,
        module: perm.module,
        description: perm.description,
        isSystem: perm.isSystem,
        createdAt: now,
        updatedAt: now,
      });
    }

    for (const roleDef of SYSTEM_ROLES_CATALOG) {
      const id = randomUUID();
      roleIdByCode.set(roleDef.code, id);
      store.roles.push({
        id,
        code: roleDef.code,
        name: roleDef.name,
        description: roleDef.description,
        scope: roleDef.scope,
        hierarchyLevel: roleDef.hierarchyLevel,
        isSystem: roleDef.isSystem,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });
      for (const permCode of roleDef.permissions) {
        const permId = permIdByCode.get(permCode)!;
        store.rolePermissions.push({
          id: randomUUID(),
          roleId: id,
          permissionId: permId,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    const pwdHash = await hashPassword('TestPass@123');

    store.users.push(
      {
        id: superAdminId,
        name: 'Super Admin',
        email: 'sa@platform.test',
        username: 'superadmin',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: ownerAId,
        name: 'Owner A',
        email: 'ownera@spice.test',
        username: 'ownera',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: managerA1Id,
        name: 'Manager A1',
        email: 'managera1@spice.test',
        username: 'managera1',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: cashierA1Id,
        name: 'Cashier A1',
        email: 'cashiera1@spice.test',
        username: 'cashiera1',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: ownerBId,
        name: 'Owner B',
        email: 'ownerb@ocean.test',
        username: 'ownerb',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: staffAId,
        name: 'Staff A Unassigned Outlet',
        email: 'staffa@spice.test',
        username: 'staffa',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
        createdAt: now,
        updatedAt: now,
      },
    );

    store.businessUsers.push(
      {
        id: randomUUID(),
        userId: ownerAId,
        businessId: businessAId,
        isOwner: true,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: randomUUID(),
        userId: managerA1Id,
        businessId: businessAId,
        isOwner: false,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: randomUUID(),
        userId: cashierA1Id,
        businessId: businessAId,
        isOwner: false,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: randomUUID(),
        userId: staffAId,
        businessId: businessAId,
        isOwner: false,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: randomUUID(),
        userId: ownerBId,
        businessId: businessBId,
        isOwner: true,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    );

    store.userOutletAccess.push(
      {
        id: randomUUID(),
        userId: managerA1Id,
        outletId: outletA1Id,
        isActive: true,
        assignedById: ownerAId,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: randomUUID(),
        userId: cashierA1Id,
        outletId: outletA1Id,
        isActive: true,
        assignedById: ownerAId,
        createdAt: now,
        updatedAt: now,
      },
    );

    store.userRoles.push(
      {
        id: randomUUID(),
        userId: superAdminId,
        roleId: roleIdByCode.get('SUPER_ADMIN')!,
        businessId: null,
        outletId: null,
        assignedById: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: randomUUID(),
        userId: ownerAId,
        roleId: roleIdByCode.get('BUSINESS_OWNER')!,
        businessId: businessAId,
        outletId: null,
        assignedById: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: randomUUID(),
        userId: managerA1Id,
        roleId: roleIdByCode.get('MANAGER')!,
        businessId: businessAId,
        outletId: outletA1Id,
        assignedById: ownerAId,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: randomUUID(),
        userId: cashierA1Id,
        roleId: roleIdByCode.get('CASHIER')!,
        businessId: businessAId,
        outletId: outletA1Id,
        assignedById: ownerAId,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: randomUUID(),
        userId: ownerBId,
        roleId: roleIdByCode.get('BUSINESS_OWNER')!,
        businessId: businessBId,
        outletId: null,
        assignedById: null,
        createdAt: now,
        updatedAt: now,
      },
    );

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(store.asPrismaService())
      .compile();

    const expressApp = moduleFixture.createNestApplication<NestExpressApplication>();
    expressApp.set('trust proxy', 1);
    expressApp.use(helmet());
    expressApp.use(cookieParser());
    expressApp.setGlobalPrefix('api/v1');
    expressApp.useGlobalPipes(createGlobalValidationPipe());
    setupSwagger(expressApp, expressApp.get<AppConfig>(appConfig.KEY));
    await expressApp.init();

    app = expressApp;

    superAdminToken = await loginAs('superadmin', '10.20.0.1');
    ownerAToken = await loginAs('ownera', '10.20.0.2');
    managerAToken = await loginAs('managera1', '10.20.0.3');
    cashierAToken = await loginAs('cashiera1', '10.20.0.4');
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('creates, lists, updates, rejects duplicate codes, and updates status for businesses while isolating unrelated businesses', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/businesses')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        businessName: 'Masala Craft Kitchens',
        legalName: 'Masala Craft Pvt Ltd',
        businessCode: 'masala_craft',
        businessType: 'CLOUD_KITCHEN',
        email: 'hello@masalacraft.in',
        city: 'Pune',
        country: 'India',
      })
      .expect(201);

    const createdBiz = (
      createRes.body as {
        data: { id: string; businessCode: string; status: BusinessStatus; businessName: string };
      }
    ).data;
    expect(createdBiz.businessCode).toBe('MASALA_CRAFT');
    expect(createdBiz.status).toBe(BusinessStatus.ACTIVE);

    // Duplicate businessCode rejected with 409
    await request(app.getHttpServer())
      .post('/api/v1/businesses')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        businessName: 'Another Kitchen',
        businessCode: 'MASALA_CRAFT',
      })
      .expect(409);

    // Owner A lists only authorized businesses (never Business B)
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/businesses?search=masala')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(200);
    const listedIds = (listRes.body as { data: { items: Array<{ id: string }> } }).data.items.map(
      (b) => b.id,
    );
    expect(listedIds).toContain(createdBiz.id);
    expect(listedIds).not.toContain(businessBId);

    // Owner A cannot access Business B
    await request(app.getHttpServer())
      .get(`/api/v1/businesses/${businessBId}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(403);

    // Update business
    const updateRes = await request(app.getHttpServer())
      .patch(`/api/v1/businesses/${createdBiz.id}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ businessName: 'Masala Craft Cloud', city: 'Mumbai' })
      .expect(200);
    expect((updateRes.body as { data: { businessName: string } }).data.businessName).toBe(
      'Masala Craft Cloud',
    );

    // Deactivate -> still inspectable by Owner -> Suspend -> Reactivate
    const deactivateRes = await request(app.getHttpServer())
      .patch(`/api/v1/businesses/${createdBiz.id}/status`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ status: BusinessStatus.INACTIVE })
      .expect(200);
    expect(
      (deactivateRes.body as { data: { status: BusinessStatus; isActive: boolean } }).data,
    ).toMatchObject({ status: BusinessStatus.INACTIVE, isActive: false });

    await request(app.getHttpServer())
      .get(`/api/v1/businesses/${createdBiz.id}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/businesses/${createdBiz.id}/status`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ status: BusinessStatus.SUSPENDED })
      .expect(200);

    const reactivateRes = await request(app.getHttpServer())
      .patch(`/api/v1/businesses/${createdBiz.id}/status`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ status: BusinessStatus.ACTIVE })
      .expect(200);
    expect((reactivateRes.body as { data: { status: BusinessStatus } }).data.status).toBe(
      BusinessStatus.ACTIVE,
    );
  });

  it('manages outlets under authorized businesses, enforces per-business code uniqueness, status transitions, and outlet isolation', async () => {
    const createOutletRes = await request(app.getHttpServer())
      .post(`/api/v1/businesses/${businessAId}/outlets`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        outletName: 'Spice Garden HSR',
        outletCode: 'sg_03',
        outletType: 'DINE_IN',
        city: 'Bengaluru',
        openingTime: '10:00',
        closingTime: '23:00',
        timezone: 'Asia/Kolkata',
      })
      .expect(201);

    const createdOutlet = (
      createOutletRes.body as { data: { id: string; outletCode: string; status: OutletStatus } }
    ).data;
    expect(createdOutlet.outletCode).toBe('SG_03');

    // Duplicate outlet code within same business rejected
    await request(app.getHttpServer())
      .post(`/api/v1/businesses/${businessAId}/outlets`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ outletName: 'Duplicate HSR', outletCode: 'SG_03' })
      .expect(409);

    // Same outlet code in a different business (by Super Admin) is allowed!
    await request(app.getHttpServer())
      .post(`/api/v1/businesses/${businessBId}/outlets`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ outletName: 'Ocean Grill HSR', outletCode: 'SG_03' })
      .expect(201);

    // Owner A cannot create, view, or update Business B outlets
    await request(app.getHttpServer())
      .post(`/api/v1/businesses/${businessBId}/outlets`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ outletName: 'Blocked', outletCode: 'BLK_01' })
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/outlets/${outletB1Id}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/outlets/${outletB1Id}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ outletName: 'Hijacked' })
      .expect(403);

    // Update & status transitions (INACTIVE -> CLOSED -> ACTIVE)
    await request(app.getHttpServer())
      .patch(`/api/v1/outlets/${createdOutlet.id}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ outletName: 'Spice Garden HSR Flagship' })
      .expect(200);

    const closedRes = await request(app.getHttpServer())
      .patch(`/api/v1/outlets/${createdOutlet.id}/status`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ status: OutletStatus.CLOSED })
      .expect(200);
    expect((closedRes.body as { data: { status: OutletStatus } }).data.status).toBe(
      OutletStatus.CLOSED,
    );

    // Manager A1 (outlet A1 only) can view Outlet A1, CANNOT access Outlet A2 or update outlets
    await request(app.getHttpServer())
      .get(`/api/v1/outlets/${outletA1Id}`)
      .set('Authorization', `Bearer ${managerAToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/outlets/${outletA2Id}`)
      .set('Authorization', `Bearer ${managerAToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/outlets/${outletA2Id}`)
      .set('Authorization', `Bearer ${managerAToken}`)
      .send({ outletName: 'Unauthorized Update' })
      .expect(403);

    const mgrListRes = await request(app.getHttpServer())
      .get(`/api/v1/businesses/${businessAId}/outlets`)
      .set('Authorization', `Bearer ${managerAToken}`)
      .expect(200);
    const mgrOutletIds = (
      mgrListRes.body as { data: { items: Array<{ id: string }> } }
    ).data.items.map((o) => o.id);
    expect(mgrOutletIds).toEqual([outletA1Id]);

    // Cashier blocked on all management endpoints
    await request(app.getHttpServer())
      .get('/api/v1/businesses')
      .set('Authorization', `Bearer ${cashierAToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/outlets')
      .set('Authorization', `Bearer ${cashierAToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/businesses')
      .set('Authorization', `Bearer ${cashierAToken}`)
      .send({ businessName: 'Rogue', businessCode: 'ROGUE' })
      .expect(403);
  });

  it('keeps business-level and outlet-level settings separated and properly authorized', async () => {
    const bizSettingsRes = await request(app.getHttpServer())
      .patch(`/api/v1/businesses/${businessAId}/settings`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        displayName: 'Spice Garden Brand',
        defaultCurrency: 'USD',
        timezone: 'America/New_York',
        taxRegistrationNumber: 'US-TAX-999',
        preferences: { consolidatedReporting: true },
      })
      .expect(200);
    expect(
      (bizSettingsRes.body as { data: { defaultCurrency: string; timezone: string } }).data,
    ).toMatchObject({ defaultCurrency: 'USD', timezone: 'America/New_York' });

    const outletSettingsRes = await request(app.getHttpServer())
      .patch(`/api/v1/outlets/${outletA1Id}/settings`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        receiptFooter: 'Thanks for visiting Downtown!',
        operationalStatus: OutletOperationalStatus.PAUSED,
        timezone: 'Asia/Kolkata',
        preferences: { autoPrintKot: true },
      })
      .expect(200);
    expect(
      (
        outletSettingsRes.body as {
          data: { receiptFooter: string; operationalStatus: OutletOperationalStatus };
        }
      ).data,
    ).toMatchObject({
      receiptFooter: 'Thanks for visiting Downtown!',
      operationalStatus: OutletOperationalStatus.PAUSED,
    });

    // Cross-business settings access denied
    await request(app.getHttpServer())
      .get(`/api/v1/businesses/${businessBId}/settings`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/outlets/${outletA2Id}/settings`)
      .set('Authorization', `Bearer ${managerAToken}`)
      .expect(403);

    // Manager lacks settings.manage
    await request(app.getHttpServer())
      .patch(`/api/v1/outlets/${outletA1Id}/settings`)
      .set('Authorization', `Bearer ${managerAToken}`)
      .send({ receiptFooter: 'Blocked' })
      .expect(403);
  });

  it('handles business & outlet user assignments, rejects cross-business outlet assignments, and documents Swagger endpoints', async () => {
    // Super Admin cannot assign Business A staff to Outlet B1 without Business B membership
    await request(app.getHttpServer())
      .post(`/api/v1/outlets/${outletB1Id}/users/${staffAId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(400);

    // Owner A cannot assign Owner B to Business A
    await request(app.getHttpServer())
      .post(`/api/v1/businesses/${businessAId}/users/${ownerBId}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ isOwner: false })
      .expect(403);

    // Manager A1 (outlet-scoped) cannot assign users to Business A
    await request(app.getHttpServer())
      .post(`/api/v1/businesses/${businessAId}/users/${staffAId}`)
      .set('Authorization', `Bearer ${managerAToken}`)
      .expect(403);

    // Assign Business A member to Outlet A1 & A2
    await request(app.getHttpServer())
      .post(`/api/v1/outlets/${outletA1Id}/users/${staffAId}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/users/${staffAId}/outlets`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ outletIds: [outletA1Id, outletA2Id] })
      .expect(201);

    const userOutletsRes = await request(app.getHttpServer())
      .get(`/api/v1/users/${staffAId}/outlets`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(200);
    const assignedOutletIds = (
      userOutletsRes.body as { data: { outlets: Array<{ outletId: string }> } }
    ).data.outlets.map((o) => o.outletId);
    expect(assignedOutletIds).toContain(outletA1Id);
    expect(assignedOutletIds).toContain(outletA2Id);

    const outletUsersRes = await request(app.getHttpServer())
      .get(`/api/v1/outlets/${outletA2Id}/users`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(200);
    expect(
      (outletUsersRes.body as { data: { items: Array<{ id: string }> } }).data.items.some(
        (u) => u.id === staffAId,
      ),
    ).toBe(true);

    // Remove outlet assignment
    await request(app.getHttpServer())
      .delete(`/api/v1/outlets/${outletA2Id}/users/${staffAId}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(200);

    // Assign staffA to another business owned by Super Admin, then remove them cleanly
    await request(app.getHttpServer())
      .post(`/api/v1/businesses/${businessBId}/users/${staffAId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(201);

    await request(app.getHttpServer())
      .delete(`/api/v1/businesses/${businessBId}/users/${staffAId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);

    // Swagger documentation includes Step 3 endpoints
    const swaggerRes = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const paths = Object.keys((swaggerRes.body as { paths: Record<string, unknown> }).paths);
    expect(paths).toContain('/api/v1/businesses');
    expect(paths).toContain('/api/v1/businesses/{id}');
    expect(paths).toContain('/api/v1/businesses/{id}/status');
    expect(paths).toContain('/api/v1/businesses/{businessId}/settings');
    expect(paths).toContain('/api/v1/businesses/{businessId}/outlets');
    expect(paths).toContain('/api/v1/outlets/{id}');
    expect(paths).toContain('/api/v1/outlets/{outletId}/settings');
    expect(paths).toContain('/api/v1/businesses/{businessId}/users/{userId}');
    expect(paths).toContain('/api/v1/outlets/{outletId}/users/{userId}');
  });
});
