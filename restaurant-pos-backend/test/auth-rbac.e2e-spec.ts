import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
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
import { RoleScope, UserStatus } from '../src/generated/prisma/enums.js';
import {
  PASSWORD_RESET_DISPATCHER,
  type PasswordResetNotification,
} from '../src/modules/auth/password-reset.dispatcher.js';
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
  code: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface DbOutlet {
  id: string;
  businessId: string;
  name: string;
  code: string;
  isActive: boolean;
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

interface DbPasswordResetToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  requestedIp: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface DbAuditLog {
  id: string;
  actorUserId: string | null;
  businessId: string | null;
  outletId: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  status: string;
  metadata: unknown;
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string | null;
  createdAt: Date;
}

class InMemoryPrismaStore {
  businesses: DbBusiness[] = [];
  outlets: DbOutlet[] = [];
  users: DbUser[] = [];
  roles: DbRole[] = [];
  permissions: DbPermission[] = [];
  rolePermissions: DbRolePermission[] = [];
  businessUsers: DbBusinessUser[] = [];
  userRoles: DbUserRole[] = [];
  userOutletAccess: DbUserOutletAccess[] = [];
  refreshTokens: DbRefreshToken[] = [];
  passwordResetTokens: DbPasswordResetToken[] = [];
  auditLogs: DbAuditLog[] = [];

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

  private hydrateRole(r: DbRole) {
    return {
      ...r,
      rolePermissions: this.rolePermissions
        .filter((rp) => rp.roleId === r.id)
        .map((rp) => ({
          ...rp,
          permission: this.permissions.find((p) => p.id === rp.permissionId)!,
        }))
        .sort((a, b) => a.permission.code.localeCompare(b.permission.code)),
    };
  }

  private matchesUserWhere(u: DbUser, where: Record<string, unknown> | undefined): boolean {
    if (!where) return true;
    if (Array.isArray(where.AND)) {
      return where.AND.every((clause) =>
        this.matchesUserWhere(u, clause as Record<string, unknown>),
      );
    }
    if (Array.isArray(where.OR)) {
      return where.OR.some((clause) => this.matchesUserWhere(u, clause as Record<string, unknown>));
    }
    if (where.status && u.status !== where.status) {
      return false;
    }
    if (typeof where.email === 'string' && u.email !== where.email) {
      return false;
    }
    if (typeof where.username === 'string' && u.username !== where.username) {
      return false;
    }
    if (
      where.id &&
      typeof where.id === 'object' &&
      Array.isArray((where.id as { in?: string[] }).in)
    ) {
      if (!(where.id as { in: string[] }).in.includes(u.id)) {
        return false;
      }
    }
    if (where.name && typeof where.name === 'object') {
      const term = String((where.name as { contains: string }).contains).toLowerCase();
      if (!u.name.toLowerCase().includes(term)) return false;
    }
    if (where.email && typeof where.email === 'object' && 'contains' in where.email) {
      const term = String((where.email as { contains: string }).contains).toLowerCase();
      if (!u.email.toLowerCase().includes(term)) return false;
    }
    if (where.username && typeof where.username === 'object' && 'contains' in where.username) {
      const term = String((where.username as { contains: string }).contains).toLowerCase();
      if (!u.username.toLowerCase().includes(term)) return false;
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
    const delegates = {
      checkHealth: vi.fn().mockResolvedValue({ status: 'up', responseTimeMs: 1.0 }),
      onModuleInit: vi.fn(),
      onModuleDestroy: vi.fn(),
      business: {
        findMany: ({ where }: { where?: { id?: { in?: string[] } } } = {}) => {
          const ids = where?.id?.in;
          return Promise.resolve(
            ids ? this.businesses.filter((b) => ids.includes(b.id)) : this.businesses,
          );
        },
      },
      outlet: {
        findUnique: ({ where }: { where: { id: string } }) =>
          Promise.resolve(this.outlets.find((o) => o.id === where.id) ?? null),
        findMany: ({ where }: { where?: { id?: { in?: string[] } } } = {}) => {
          const ids = where?.id?.in;
          return Promise.resolve(
            ids ? this.outlets.filter((o) => ids.includes(o.id)) : this.outlets,
          );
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
        findUniqueOrThrow: async ({ where }: { where: { id: string } }) => {
          const found = await delegates.user.findUnique({ where });
          if (!found) throw new Error('User not found');
          return found;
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
        } = {}) => {
          const filtered = this.users
            .filter((u) => this.matchesUserWhere(u, where))
            .slice(skip, skip + take)
            .map((u) => this.hydrateUser(u));
          return Promise.resolve(filtered);
        },
        count: ({ where }: { where?: Record<string, unknown> } = {}) =>
          Promise.resolve(this.users.filter((u) => this.matchesUserWhere(u, where)).length),
        create: ({
          data,
        }: {
          data: Partial<DbUser> & {
            name: string;
            email: string;
            username: string;
            passwordHash: string;
          };
        }) => {
          const now = new Date();
          const created: DbUser = {
            id: data.id ?? randomUUID(),
            name: data.name,
            email: data.email,
            username: data.username,
            phone: data.phone ?? null,
            passwordHash: data.passwordHash,
            status: data.status ?? UserStatus.ACTIVE,
            lastLoginAt: null,
            passwordChangedAt: null,
            createdAt: now,
            updatedAt: now,
          };
          this.users.push(created);
          return Promise.resolve(this.hydrateUser(created));
        },
        update: ({ where, data }: { where: { id: string }; data: Partial<DbUser> }) => {
          const user = this.users.find((u) => u.id === where.id);
          if (!user) throw new Error('User not found');
          Object.assign(user, data, { updatedAt: new Date() });
          return Promise.resolve(this.hydrateUser(user));
        },
      },
      role: {
        findUnique: ({ where }: { where: { id?: string; code?: string } }) => {
          const found = this.roles.find(
            (r) => (where.id && r.id === where.id) || (where.code && r.code === where.code),
          );
          return Promise.resolve(found ? this.hydrateRole(found) : null);
        },
        findUniqueOrThrow: async ({ where }: { where: { id: string } }) => {
          const found = await delegates.role.findUnique({ where });
          if (!found) throw new Error('Role not found');
          return found;
        },
        findMany: ({
          where,
          skip = 0,
          take = 100,
        }: {
          where?: { id?: { in?: string[] }; isActive?: boolean; scope?: RoleScope };
          skip?: number;
          take?: number;
        } = {}) => {
          let list = [...this.roles];
          if (where?.id?.in) list = list.filter((r) => where.id!.in!.includes(r.id));
          if (where?.isActive !== undefined)
            list = list.filter((r) => r.isActive === where.isActive);
          if (where?.scope) list = list.filter((r) => r.scope === where.scope);
          return Promise.resolve(list.slice(skip, skip + take).map((r) => this.hydrateRole(r)));
        },
        count: () => Promise.resolve(this.roles.length),
        create: ({ data }: { data: Partial<DbRole> & { code: string; name: string } }) => {
          const now = new Date();
          const role: DbRole = {
            id: randomUUID(),
            code: data.code,
            name: data.name,
            description: data.description ?? null,
            scope: data.scope ?? RoleScope.OUTLET,
            hierarchyLevel: data.hierarchyLevel ?? 50,
            isSystem: data.isSystem ?? false,
            isActive: data.isActive ?? true,
            createdAt: now,
            updatedAt: now,
          };
          this.roles.push(role);
          return Promise.resolve(this.hydrateRole(role));
        },
        update: ({ where, data }: { where: { id: string }; data: Partial<DbRole> }) => {
          const role = this.roles.find((r) => r.id === where.id);
          if (!role) throw new Error('Role not found');
          Object.assign(role, data, { updatedAt: new Date() });
          return Promise.resolve(this.hydrateRole(role));
        },
        delete: ({ where }: { where: { id: string } }) => {
          const idx = this.roles.findIndex((r) => r.id === where.id);
          if (idx === -1) throw new Error('Role not found');
          const [removed] = this.roles.splice(idx, 1);
          this.rolePermissions = this.rolePermissions.filter((rp) => rp.roleId !== where.id);
          return Promise.resolve(removed);
        },
      },
      permission: {
        findUnique: ({ where }: { where: { code?: string; id?: string } }) =>
          Promise.resolve(
            this.permissions.find(
              (p) => (where.code && p.code === where.code) || (where.id && p.id === where.id),
            ) ?? null,
          ),
        findMany: ({ where }: { where?: { id?: { in?: string[] }; module?: string } } = {}) => {
          let list = [...this.permissions];
          if (where?.id?.in) list = list.filter((p) => where.id!.in!.includes(p.id));
          if (where?.module) list = list.filter((p) => p.module === where.module);
          return Promise.resolve(list);
        },
        create: ({
          data,
        }: {
          data: Partial<DbPermission> & { code: string; name: string; module: string };
        }) => {
          const now = new Date();
          const p: DbPermission = {
            id: randomUUID(),
            code: data.code,
            name: data.name,
            module: data.module,
            description: data.description ?? null,
            isSystem: data.isSystem ?? false,
            createdAt: now,
            updatedAt: now,
          };
          this.permissions.push(p);
          return Promise.resolve(p);
        },
      },
      rolePermission: {
        createMany: ({ data }: { data: Array<{ roleId: string; permissionId: string }> }) => {
          const now = new Date();
          for (const item of data) {
            if (
              !this.rolePermissions.some(
                (rp) => rp.roleId === item.roleId && rp.permissionId === item.permissionId,
              )
            ) {
              this.rolePermissions.push({
                id: randomUUID(),
                roleId: item.roleId,
                permissionId: item.permissionId,
                createdAt: now,
                updatedAt: now,
              });
            }
          }
          return Promise.resolve({ count: data.length });
        },
        deleteMany: ({ where }: { where: { roleId: string; permissionId?: { in: string[] } } }) => {
          this.rolePermissions = this.rolePermissions.filter((rp) => {
            if (rp.roleId !== where.roleId) return true;
            if (where.permissionId?.in) {
              return !where.permissionId.in.includes(rp.permissionId);
            }
            return false;
          });
          return Promise.resolve({ count: 1 });
        },
      },
      businessUser: {
        createMany: ({
          data,
        }: {
          data: Array<{
            userId: string;
            businessId: string;
            isOwner?: boolean;
            isActive?: boolean;
          }>;
        }) => {
          const now = new Date();
          for (const item of data) {
            if (
              !this.businessUsers.some(
                (bu) => bu.userId === item.userId && bu.businessId === item.businessId,
              )
            ) {
              this.businessUsers.push({
                id: randomUUID(),
                userId: item.userId,
                businessId: item.businessId,
                isOwner: item.isOwner ?? false,
                isActive: item.isActive ?? true,
                createdAt: now,
                updatedAt: now,
              });
            }
          }
          return Promise.resolve({ count: data.length });
        },
        deleteMany: ({ where }: { where: { userId: string; businessId?: { in: string[] } } }) => {
          this.businessUsers = this.businessUsers.filter((bu) => {
            if (bu.userId !== where.userId) return true;
            if (where.businessId?.in) return !where.businessId.in.includes(bu.businessId);
            return false;
          });
          return Promise.resolve({ count: 1 });
        },
      },
      userOutletAccess: {
        createMany: ({
          data,
        }: {
          data: Array<{
            userId: string;
            outletId: string;
            isActive?: boolean;
            assignedById?: string;
          }>;
        }) => {
          const now = new Date();
          for (const item of data) {
            if (
              !this.userOutletAccess.some(
                (oa) => oa.userId === item.userId && oa.outletId === item.outletId,
              )
            ) {
              this.userOutletAccess.push({
                id: randomUUID(),
                userId: item.userId,
                outletId: item.outletId,
                isActive: item.isActive ?? true,
                assignedById: item.assignedById ?? null,
                createdAt: now,
                updatedAt: now,
              });
            }
          }
          return Promise.resolve({ count: data.length });
        },
        deleteMany: ({
          where,
        }: {
          where: {
            userId: string;
            OR?: Array<{ outlet?: { businessId: { in: string[] } }; outletId?: { in: string[] } }>;
          };
        }) => {
          this.userOutletAccess = this.userOutletAccess.filter((oa) => {
            if (oa.userId !== where.userId) return true;
            if (!where.OR) return false;
            const outlet = this.outlets.find((o) => o.id === oa.outletId);
            const shouldDelete = where.OR.some((clause) => {
              if (clause.outlet?.businessId?.in && outlet) {
                return clause.outlet.businessId.in.includes(outlet.businessId);
              }
              if (clause.outletId?.in) {
                return clause.outletId.in.includes(oa.outletId);
              }
              return false;
            });
            return !shouldDelete;
          });
          return Promise.resolve({ count: 1 });
        },
      },
      userRole: {
        count: ({ where }: { where: { roleId: string } }) =>
          Promise.resolve(this.userRoles.filter((ur) => ur.roleId === where.roleId).length),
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
        deleteMany: ({ where }: { where: { userId: string; businessId?: { in: string[] } } }) => {
          this.userRoles = this.userRoles.filter((ur) => {
            if (ur.userId !== where.userId) return true;
            if (where.businessId?.in) {
              return !ur.businessId || !where.businessId.in.includes(ur.businessId);
            }
            return false;
          });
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
            ipAddress?: string | null;
            userAgent?: string | null;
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
            ipAddress: data.ipAddress ?? null,
            userAgent: data.userAgent ?? null,
            createdAt: now,
            updatedAt: now,
          };
          this.refreshTokens.push(rt);
          return Promise.resolve(rt);
        },
        findUnique: ({ where }: { where: { id?: string; tokenHash?: string } }) => {
          const rt = this.refreshTokens.find(
            (t) =>
              (where.id && t.id === where.id) ||
              (where.tokenHash && t.tokenHash === where.tokenHash),
          );
          if (!rt) return Promise.resolve(null);
          const user = this.users.find((u) => u.id === rt.userId)!;
          return Promise.resolve({ ...rt, user });
        },
        update: ({ where, data }: { where: { id: string }; data: Partial<DbRefreshToken> }) => {
          const rt = this.refreshTokens.find((t) => t.id === where.id);
          if (!rt) throw new Error('RefreshToken not found');
          Object.assign(rt, data, { updatedAt: new Date() });
          return Promise.resolve(rt);
        },
        updateMany: ({
          where,
          data,
        }: {
          where: { userId?: string; familyId?: string; revokedAt?: null };
          data: Partial<DbRefreshToken>;
        }) => {
          let count = 0;
          for (const rt of this.refreshTokens) {
            if (where.userId && rt.userId !== where.userId) continue;
            if (where.familyId && rt.familyId !== where.familyId) continue;
            if (where.revokedAt === null && rt.revokedAt !== null) continue;
            Object.assign(rt, data, { updatedAt: new Date() });
            count++;
          }
          return Promise.resolve({ count });
        },
      },
      passwordResetToken: {
        create: ({
          data,
        }: {
          data: {
            userId: string;
            tokenHash: string;
            expiresAt: Date;
            requestedIp?: string | null;
          };
        }) => {
          const now = new Date();
          const prt: DbPasswordResetToken = {
            id: randomUUID(),
            userId: data.userId,
            tokenHash: data.tokenHash,
            expiresAt: data.expiresAt,
            usedAt: null,
            requestedIp: data.requestedIp ?? null,
            createdAt: now,
            updatedAt: now,
          };
          this.passwordResetTokens.push(prt);
          return Promise.resolve(prt);
        },
        findUnique: ({ where }: { where: { tokenHash: string } }) => {
          const prt = this.passwordResetTokens.find((t) => t.tokenHash === where.tokenHash);
          if (!prt) return Promise.resolve(null);
          const user = this.users.find((u) => u.id === prt.userId)!;
          return Promise.resolve({ ...prt, user });
        },
        updateMany: ({
          where,
          data,
        }: {
          where: { userId: string; usedAt?: null };
          data: Partial<DbPasswordResetToken>;
        }) => {
          let count = 0;
          for (const prt of this.passwordResetTokens) {
            if (prt.userId !== where.userId) continue;
            if (where.usedAt === null && prt.usedAt !== null) continue;
            Object.assign(prt, data, { updatedAt: new Date() });
            count++;
          }
          return Promise.resolve({ count });
        },
      },
      auditLog: {
        create: ({ data }: { data: Omit<DbAuditLog, 'id' | 'createdAt'> }) => {
          const entry: DbAuditLog = {
            ...data,
            id: randomUUID(),
            createdAt: new Date(),
          };
          this.auditLogs.push(entry);
          return Promise.resolve(entry);
        },
      },
    };

    return {
      ...delegates,
      $transaction: async <T>(cb: (tx: typeof delegates) => Promise<T>): Promise<T> =>
        cb(delegates),
    };
  }
}

describe('Auth, Users, Roles, Permissions & Tenant Isolation (e2e)', () => {
  let app: INestApplication<App>;
  let store: InMemoryPrismaStore;
  let capturedResetNotifications: PasswordResetNotification[];
  let jwtService: JwtService;

  const businessAId = '10000000-0000-4000-8000-000000000001';
  const businessBId = '10000000-0000-4000-8000-000000000002';
  const outletA1Id = '20000000-0000-4000-8000-000000000001';
  const outletA2Id = '20000000-0000-4000-8000-000000000002';
  const outletB1Id = '20000000-0000-4000-8000-000000000003';

  let ownerAId: string;
  let managerA1Id: string;
  let cashierA1Id: string;
  let ownerBId: string;
  let inactiveUserId: string;
  let roleIdByCode: Map<string, string>;
  let permIdByCode: Map<string, string>;

  beforeAll(async () => {
    store = new InMemoryPrismaStore();
    capturedResetNotifications = [];
    roleIdByCode = new Map();
    permIdByCode = new Map();

    const now = new Date();
    store.businesses.push(
      {
        id: businessAId,
        name: 'Spice Garden Group',
        code: 'BIZ_A',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: businessBId,
        name: 'Ocean Grill Group',
        code: 'BIZ_B',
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
        code: 'A1',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: outletA2Id,
        businessId: businessAId,
        name: 'Spice Garden Airport',
        code: 'A2',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: outletB1Id,
        businessId: businessBId,
        name: 'Ocean Grill Pier',
        code: 'B1',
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

    const testPassHash = await hashPassword('TestPass@123');
    ownerAId = '30000000-0000-4000-8000-000000000001';
    managerA1Id = '30000000-0000-4000-8000-000000000002';
    cashierA1Id = '30000000-0000-4000-8000-000000000003';
    ownerBId = '30000000-0000-4000-8000-000000000004';
    inactiveUserId = '30000000-0000-4000-8000-000000000005';

    store.users.push(
      {
        id: ownerAId,
        name: 'Owner A',
        email: 'ownera@spice.test',
        username: 'ownera',
        phone: null,
        passwordHash: testPassHash,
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
        passwordHash: testPassHash,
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
        passwordHash: testPassHash,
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
        passwordHash: testPassHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: inactiveUserId,
        name: 'Inactive Staff',
        email: 'inactive@spice.test',
        username: 'inactive',
        phone: null,
        passwordHash: testPassHash,
        status: UserStatus.INACTIVE,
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
        userId: ownerBId,
        businessId: businessBId,
        isOwner: true,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: randomUUID(),
        userId: inactiveUserId,
        businessId: businessAId,
        isOwner: false,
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
      .overrideProvider(PASSWORD_RESET_DISPATCHER)
      .useValue({
        dispatch: (notification: PasswordResetNotification) => {
          capturedResetNotifications.push(notification);
        },
      })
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
    jwtService = moduleFixture.get(JwtService);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('logs in via email/username, sets HttpOnly cookie, omits passwordHash, and rejects invalid/inactive logins', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.0.0.1')
      .send({ identifier: 'ownera@spice.test', password: 'TestPass@123' })
      .expect(200);

    const body = loginRes.body as {
      success: boolean;
      data: {
        accessToken: string;
        refreshToken: string;
        user: { id: string; permissions: string[] };
      };
    };
    expect(body.success).toBe(true);
    expect(body.data.accessToken).toBeDefined();
    expect(body.data.refreshToken).toBeDefined();
    expect(body.data.user.id).toBe(ownerAId);
    expect(JSON.stringify(loginRes.body)).not.toContain('passwordHash');

    const cookies = loginRes.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.includes('refresh_token=') && c.includes('HttpOnly'))).toBe(true);

    // Invalid credentials
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.0.0.2')
      .send({ identifier: 'ownera', password: 'WrongPassword@1' })
      .expect(401);

    // Inactive user rejection
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.0.0.3')
      .send({ identifier: 'inactive', password: 'TestPass@123' })
      .expect(403);
  });

  it('rejects expired access tokens with 401', async () => {
    const expiredAccess = await jwtService.signAsync(
      { sub: ownerAId, jti: randomUUID(), type: 'access', pwdUpdatedAt: 0 },
      {
        secret: process.env.JWT_SECRET,
        expiresIn: -60,
        issuer: 'restaurant-pos-backend',
        audience: 'restaurant-pos-api',
      },
    );

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${expiredAccess}`)
      .expect(401);
  });

  it('rotates refresh tokens, detects token reuse theft, and invalidates on logout', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.0.0.4')
      .send({ identifier: 'managera1', password: 'TestPass@123' })
      .expect(200);

    const firstRefresh = (loginRes.body as { data: { refreshToken: string } }).data.refreshToken;
    const firstAccess = (loginRes.body as { data: { accessToken: string } }).data.accessToken;

    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('X-Forwarded-For', '10.0.0.4')
      .send({ refreshToken: firstRefresh })
      .expect(200);

    const rotatedRefresh = (refreshRes.body as { data: { refreshToken: string } }).data
      .refreshToken;
    expect(rotatedRefresh).not.toBe(firstRefresh);

    // Reuse of old refresh token must fail AND revoke the rotated token in the same family
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('X-Forwarded-For', '10.0.0.4')
      .send({ refreshToken: firstRefresh })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('X-Forwarded-For', '10.0.0.4')
      .send({ refreshToken: rotatedRefresh })
      .expect(401);

    // Fresh login then logout
    const login2 = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.0.0.5')
      .send({ identifier: 'managera1', password: 'TestPass@123' })
      .expect(200);

    const token2 = (login2.body as { data: { accessToken: string; refreshToken: string } }).data;
    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${firstAccess}`)
      .send({ refreshToken: token2.refreshToken })
      .expect(200);

    // Wait: token2 belongs to managerA1 too, so revoking token2 succeeds and next refresh fails
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('X-Forwarded-For', '10.0.0.5')
      .send({ refreshToken: token2.refreshToken })
      .expect(401);
  });

  it('enforces permissions, business isolation, outlet isolation, and prevents unauthorized role assignment', async () => {
    const ownerALogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.0.0.6')
      .send({ identifier: 'ownera', password: 'TestPass@123' })
      .expect(200);
    const ownerAToken = (ownerALogin.body as { data: { accessToken: string } }).data.accessToken;

    const managerLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.0.0.7')
      .send({ identifier: 'managera1', password: 'TestPass@123' })
      .expect(200);
    const managerToken = (managerLogin.body as { data: { accessToken: string } }).data.accessToken;

    const cashierLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.0.0.8')
      .send({ identifier: 'cashiera1', password: 'TestPass@123' })
      .expect(200);
    const cashierToken = (cashierLogin.body as { data: { accessToken: string } }).data.accessToken;

    // Cashier lacks users.manage & roles.manage -> 403 on all admin APIs
    await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        name: 'Blocked User',
        email: 'blocked@spice.test',
        username: 'blockeduser',
        password: 'StrongUser@123',
      })
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/roles')
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/roles')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ code: 'ROGUE', name: 'Rogue' })
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/permissions')
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/permissions')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ code: 'pos.hack', name: 'Hack', module: 'pos' })
      .expect(403);

    // Owner A list users -> sees only Business A users (never Owner B)
    const ownerAUsersRes = await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(200);
    const listedUserIds = (
      ownerAUsersRes.body as { data: { items: Array<{ id: string }> } }
    ).data.items.map((u) => u.id);
    expect(listedUserIds).toContain(managerA1Id);
    expect(listedUserIds).not.toContain(ownerBId);

    // Owner A cannot access Owner B by changing ID -> 403
    await request(app.getHttpServer())
      .get(`/api/v1/users/${ownerBId}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(403);

    // Owner A cannot filter by Business B -> 403
    await request(app.getHttpServer())
      .get(`/api/v1/users?businessId=${businessBId}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(403);

    // Manager A1 (outlet A1 only) cannot create user in outlet A2 -> 403
    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Rogue Staff',
        email: 'rogue@spice.test',
        username: 'roguestaff',
        password: 'StrongUser@123',
        businessIds: [businessAId],
        outletIds: [outletA2Id],
        roleAssignments: [
          {
            roleId: roleIdByCode.get('CASHIER')!,
            businessId: businessAId,
            outletId: outletA2Id,
          },
        ],
      })
      .expect(403);

    // Owner A cannot assign SUPER_ADMIN -> 403
    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        name: 'Attempt Super',
        email: 'attemptsuper@spice.test',
        username: 'attemptsuper',
        password: 'StrongUser@123',
        businessIds: [businessAId],
        roleAssignments: [{ roleId: roleIdByCode.get('SUPER_ADMIN')!, businessId: businessAId }],
      })
      .expect(403);

    // Owner A can create a cashier in Outlet A2, deactivate them, and re-activate them
    const createdRes = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        name: 'New Cashier A2',
        email: 'cashiera2@spice.test',
        username: 'cashiera2',
        password: 'StrongUser@123',
        businessIds: [businessAId],
        outletIds: [outletA2Id],
        roleAssignments: [
          {
            roleId: roleIdByCode.get('CASHIER')!,
            businessId: businessAId,
            outletId: outletA2Id,
          },
        ],
      })
      .expect(201);

    const newCashierId = (createdRes.body as { data: { id: string } }).data.id;
    expect(JSON.stringify(createdRes.body)).not.toContain('passwordHash');

    // Manager A1 (Outlet A1 only) cannot read, list, filter, or update Outlet A2's user or Owner A
    const mgrUsersRes = await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);
    const mgrListedIds = (
      mgrUsersRes.body as { data: { items: Array<{ id: string }> } }
    ).data.items.map((u) => u.id);
    expect(mgrListedIds).toContain(cashierA1Id);
    expect(mgrListedIds).not.toContain(newCashierId);
    expect(mgrListedIds).not.toContain(ownerAId);

    await request(app.getHttpServer())
      .get(`/api/v1/users/${newCashierId}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/users/${ownerAId}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/users?outletId=${outletA2Id}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/users/${newCashierId}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ name: 'Hijacked Name' })
      .expect(403);

    // New cashier logs in
    const c2Login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.0.0.9')
      .send({ identifier: 'cashiera2', password: 'StrongUser@123' })
      .expect(200);
    const c2Access = (c2Login.body as { data: { accessToken: string; refreshToken: string } }).data;

    // Owner A deactivates new cashier -> existing access & refresh tokens are immediately rejected
    await request(app.getHttpServer())
      .patch(`/api/v1/users/${newCashierId}/status`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ status: UserStatus.INACTIVE })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${c2Access.accessToken}`)
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('X-Forwarded-For', '10.0.0.9')
      .send({ refreshToken: c2Access.refreshToken })
      .expect(401);

    // Re-activate user
    await request(app.getHttpServer())
      .patch(`/api/v1/users/${newCashierId}/status`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ status: UserStatus.ACTIVE })
      .expect(200);
  });

  it('protects system-critical roles, supports custom role/permission management, password change & reset, rate limiting, and Swagger docs', async () => {
    const ownerALogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.0.0.10')
      .send({ identifier: 'ownera', password: 'TestPass@123' })
      .expect(200);
    const ownerAToken = (ownerALogin.body as { data: { accessToken: string } }).data.accessToken;

    // Cannot delete system-critical role
    await request(app.getHttpServer())
      .delete(`/api/v1/roles/${roleIdByCode.get('CASHIER')!}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(403);

    // Create custom role, update permissions, then delete it
    const createRoleRes = await request(app.getHttpServer())
      .post('/api/v1/roles')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        code: 'HOSTESS',
        name: 'Dining Hostess',
        scope: RoleScope.OUTLET,
        hierarchyLevel: 70,
        permissionIds: [permIdByCode.get('pos.view')!],
      })
      .expect(201);
    const hostessRoleId = (createRoleRes.body as { data: { id: string } }).data.id;

    await request(app.getHttpServer())
      .put(`/api/v1/roles/${hostessRoleId}/permissions`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        permissionIds: [permIdByCode.get('pos.view')!, permIdByCode.get('dashboard.view')!],
      })
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/roles/${hostessRoleId}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(200);

    // Forgot & Reset Password (non-enumerating)
    const forgotMissing = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .set('X-Forwarded-For', '10.0.0.11')
      .send({ email: 'doesnotexist@spice.test' })
      .expect(200);

    const forgotExisting = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .set('X-Forwarded-For', '10.0.0.12')
      .send({ email: 'ownera@spice.test' })
      .expect(200);

    expect((forgotMissing.body as { data: unknown }).data).toEqual(
      (forgotExisting.body as { data: unknown }).data,
    );
    expect(capturedResetNotifications).toHaveLength(1);
    const resetToken = capturedResetNotifications[0].token;

    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .set('X-Forwarded-For', '10.0.0.12')
      .send({ token: resetToken, newPassword: 'ResetPass@456' })
      .expect(200);

    // Old access token invalidated after password reset
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(401);

    // Login with new password, then change password back
    const newLoginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.0.0.13')
      .send({ identifier: 'ownera', password: 'ResetPass@456' })
      .expect(200);
    const newOwnerToken = (newLoginRes.body as { data: { accessToken: string } }).data.accessToken;

    await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${newOwnerToken}`)
      .send({ currentPassword: 'ResetPass@456', newPassword: 'TestPass@123' })
      .expect(200);

    // Rate limiting on login (limit 5 per minute)
    for (let i = 0; i < 5; i++) {
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', '10.0.0.99')
        .send({ identifier: 'ownera', password: 'WrongPassword' })
        .expect(401);
    }
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.0.0.99')
      .send({ identifier: 'ownera', password: 'WrongPassword' })
      .expect(429);

    // Swagger documentation includes all Step 2 routes
    const swaggerRes = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const paths = Object.keys((swaggerRes.body as { paths: Record<string, unknown> }).paths);
    expect(paths).toContain('/api/v1/auth/login');
    expect(paths).toContain('/api/v1/users');
    expect(paths).toContain('/api/v1/roles');
    expect(paths).toContain('/api/v1/permissions');
    expect(paths).toContain('/api/v1/health');
  });
});
