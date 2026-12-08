import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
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
  ComboSelectionMode,
  MenuChannelType,
  MenuDayOfWeek,
  MenuImportStatus,
  MenuItemType,
  MenuPublishOutletStatus,
  MenuPublishStatus,
  MenuRecordStatus,
  MenuScheduleType,
  MenuStockStatus,
  MenuVersionStatus,
  OutletStatus,
  Prisma,
  RoleScope,
  UserStatus,
} from '../src/generated/prisma/client.js';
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

// Valid 1x1 transparent PNG bytes for authentic multipart upload verification.
const VALID_1X1_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

interface MemCategory {
  id: string;
  businessId: string;
  parentId: string | null;
  name: string;
  description: string | null;
  image: string | null;
  sortOrder: number;
  status: MenuRecordStatus;
  createdAt: Date;
  updatedAt: Date;
}

interface MemItem {
  id: string;
  businessId: string;
  categoryId: string;
  name: string;
  description: string | null;
  image: string | null;
  imageMeta: Prisma.JsonValue | null;
  sku: string | null;
  shortCode: string | null;
  barcode: string | null;
  itemType: MenuItemType;
  basePrice: Prisma.Decimal;
  taxClassCode: string | null;
  sortOrder: number;
  status: MenuRecordStatus;
  createdAt: Date;
  updatedAt: Date;
}

interface MemVariant {
  id: string;
  businessId: string;
  menuItemId: string;
  name: string;
  sku: string | null;
  price: Prisma.Decimal;
  isAvailable: boolean;
  sortOrder: number;
  status: MenuRecordStatus;
  createdAt: Date;
  updatedAt: Date;
}

interface MemChannel {
  id: string;
  businessId: string;
  channelType: MenuChannelType;
  name: string;
  code: string;
  isActive: boolean;
  config: Prisma.JsonValue | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MemChannelItem {
  id: string;
  businessId: string;
  channelId: string;
  menuItemId: string;
  isEnabled: boolean;
  isAvailable: boolean;
  price: Prisma.Decimal | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MemPrice {
  id: string;
  businessId: string;
  menuItemId: string;
  variantId: string | null;
  outletId: string | null;
  channelId: string | null;
  price: Prisma.Decimal;
  effectiveFrom: Date | null;
  effectiveTo: Date | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface MemSchedule {
  id: string;
  businessId: string;
  outletId: string | null;
  categoryId: string | null;
  menuItemId: string | null;
  name: string;
  scheduleType: MenuScheduleType;
  daysOfWeek: MenuDayOfWeek[];
  startTime: string;
  endTime: string;
  validFrom: Date | null;
  validTo: Date | null;
  overridePrice: Prisma.Decimal | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface MemAvailability {
  id: string;
  businessId: string;
  outletId: string | null;
  menuItemId: string;
  isManuallyEnabled: boolean;
  stockStatus: MenuStockStatus;
  unavailableReason: string | null;
  updatedById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MemOutletMenu {
  id: string;
  businessId: string;
  outletId: string;
  name: string | null;
  useBusinessDefault: boolean;
  lastPublishedVersionId: string | null;
  lastPublishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MemOutletMenuCategory {
  id: string;
  outletMenuId: string;
  categoryId: string;
  isEnabled: boolean;
  sortOrderOverride: number | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MemOutletMenuItem {
  id: string;
  outletMenuId: string;
  outletId: string;
  menuItemId: string;
  isEnabled: boolean;
  isAvailable: boolean;
  customPrice: Prisma.Decimal | null;
  isCustomized: boolean;
  createdAt: Date;
  updatedAt: Date;
}

class InMemoryMenuPrisma {
  businesses: Array<{
    id: string;
    name: string;
    code: string;
    status: BusinessStatus;
    isActive: boolean;
    createdAt: Date;
  }> = [];
  businessSettings: Array<{ businessId: string; defaultCurrency: string; timezone: string }> = [];
  outlets: Array<{
    id: string;
    businessId: string;
    name: string;
    code: string;
    status: OutletStatus;
    isActive: boolean;
    city: string | null;
    timezone: string | null;
    createdAt: Date;
  }> = [];
  outletSettings: Array<{ outletId: string; timezone: string }> = [];
  users: Array<{
    id: string;
    name: string;
    email: string;
    username: string;
    phone: string | null;
    passwordHash: string;
    status: UserStatus;
    lastLoginAt: Date | null;
    passwordChangedAt: Date | null;
  }> = [];
  roles: Array<{
    id: string;
    code: string;
    name: string;
    scope: RoleScope;
    hierarchyLevel: number;
    isSystem: boolean;
    isActive: boolean;
  }> = [];
  permissions: Array<{
    id: string;
    code: string;
    name: string;
    module: string;
    isSystem: boolean;
  }> = [];
  rolePermissions: Array<{ id: string; roleId: string; permissionId: string }> = [];
  businessUsers: Array<{
    userId: string;
    businessId: string;
    isOwner: boolean;
    isActive: boolean;
  }> = [];
  userRoles: Array<{
    userId: string;
    roleId: string;
    businessId: string | null;
    outletId: string | null;
  }> = [];
  userOutletAccess: Array<{ userId: string; outletId: string; isActive: boolean }> = [];
  refreshTokens: Array<{
    id: string;
    userId: string;
    familyId: string;
    tokenHash: string;
    expiresAt: Date;
    revokedAt: Date | null;
    replacedByTokenId: string | null;
  }> = [];

  categories: MemCategory[] = [];
  items: MemItem[] = [];
  variants: MemVariant[] = [];
  modifierGroups: Array<{
    id: string;
    businessId: string;
    name: string;
    description: string | null;
    isMandatory: boolean;
    minSelections: number;
    maxSelections: number;
    sortOrder: number;
    status: MenuRecordStatus;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  modifierOptions: Array<{
    id: string;
    modifierGroupId: string;
    name: string;
    additionalPrice: Prisma.Decimal;
    maxQuantity: number;
    isDefault: boolean;
    sortOrder: number;
    status: MenuRecordStatus;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  itemModifierLinks: Array<{
    id: string;
    menuItemId: string;
    modifierGroupId: string;
    sortOrder: number;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  combos: Array<{
    id: string;
    businessId: string;
    name: string;
    description: string | null;
    image: string | null;
    comboPrice: Prisma.Decimal;
    sortOrder: number;
    status: MenuRecordStatus;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  comboItems: Array<{
    id: string;
    comboId: string;
    menuItemId: string;
    variantId: string | null;
    groupName: string | null;
    selectionMode: ComboSelectionMode;
    isSelectable: boolean;
    quantity: number;
    additionalPrice: Prisma.Decimal;
    sortOrder: number;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  channels: MemChannel[] = [];
  channelItems: MemChannelItem[] = [];
  prices: MemPrice[] = [];
  schedules: MemSchedule[] = [];
  availabilities: MemAvailability[] = [];
  outletMenus: MemOutletMenu[] = [];
  outletMenuCategories: MemOutletMenuCategory[] = [];
  outletMenuItems: MemOutletMenuItem[] = [];
  versions: Array<{
    id: string;
    businessId: string;
    versionNumber: number;
    label: string | null;
    changeSummary: string | null;
    status: MenuVersionStatus;
    snapshot: Prisma.JsonValue;
    createdById: string | null;
    publishedById: string | null;
    publishedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  publishJobs: Array<{
    id: string;
    businessId: string;
    versionId: string;
    mergePolicy: string;
    status: MenuPublishStatus;
    totalOutlets: number;
    successCount: number;
    failedCount: number;
    createdById: string | null;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  publishOutletResults: Array<{
    id: string;
    publishJobId: string;
    outletId: string;
    status: MenuPublishOutletStatus;
    errorMessage: string | null;
    appliedCount: number;
    skippedOverrideCount: number;
    attemptedAt: Date;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  importJobs: Array<{
    id: string;
    businessId: string;
    fileName: string;
    status: MenuImportStatus;
    totalRows: number;
    validRows: number;
    errorRows: number;
    errors: Prisma.JsonValue | null;
    parsedPayload: Prisma.JsonValue | null;
    summary: Prisma.JsonValue | null;
    createdById: string | null;
    committedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }> = [];

  private hydrateUser(u: (typeof this.users)[number]) {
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

  private hydrateOutlet(o: (typeof this.outlets)[number]) {
    const biz = this.businesses.find((b) => b.id === o.businessId)!;
    return {
      ...o,
      settings: this.outletSettings.find((s) => s.outletId === o.id) ?? null,
      business: {
        ...biz,
        settings: this.businessSettings.find((s) => s.businessId === biz.id) ?? null,
      },
    };
  }

  private hydrateCategory(cat: MemCategory) {
    return {
      ...cat,
      _count: {
        items: this.items.filter((i) => i.categoryId === cat.id).length,
        children: this.categories.filter((c) => c.parentId === cat.id).length,
      },
    };
  }

  private hydrateItem(item: MemItem) {
    const category = this.categories.find((c) => c.id === item.categoryId)!;
    return {
      ...item,
      category,
      variants: this.variants.filter((v) => v.menuItemId === item.id),
      modifierLinks: this.itemModifierLinks
        .filter((l) => l.menuItemId === item.id)
        .map((l) => {
          const grp = this.modifierGroups.find((g) => g.id === l.modifierGroupId)!;
          return {
            ...l,
            modifierGroup: {
              ...grp,
              options: this.modifierOptions.filter((o) => o.modifierGroupId === grp.id),
            },
          };
        }),
      channelItems: this.channelItems.filter((ci) => ci.menuItemId === item.id),
      _count: {
        comboItems: this.comboItems.filter((ci) => ci.menuItemId === item.id).length,
      },
    };
  }

  asPrismaService() {
    const tx = {
      checkHealth: vi.fn().mockResolvedValue({ status: 'up', responseTimeMs: 1.0 }),
      onModuleInit: vi.fn(),
      onModuleDestroy: vi.fn(),
      business: {
        findUnique: ({ where }: { where: { id: string } }) =>
          Promise.resolve(this.businesses.find((b) => b.id === where.id) ?? null),
      },
      outlet: {
        findUnique: ({ where }: { where: { id: string } }) => {
          const o = this.outlets.find((x) => x.id === where.id);
          return Promise.resolve(o ? this.hydrateOutlet(o) : null);
        },
        findMany: ({
          where,
        }: {
          where?: { businessId?: string; id?: { in?: string[] }; status?: OutletStatus };
        } = {}) => {
          const list = this.outlets.filter((o) => {
            if (where?.businessId && o.businessId !== where.businessId) return false;
            if (where?.status && o.status !== where.status) return false;
            if (where?.id?.in && !where.id.in.includes(o.id)) return false;
            return true;
          });
          return Promise.resolve(list.map((o) => this.hydrateOutlet(o)));
        },
      },
      user: {
        findUnique: ({ where }: { where: { id?: string; email?: string; username?: string } }) => {
          const u = this.users.find(
            (x) =>
              (where.id && x.id === where.id) ||
              (where.email && x.email === where.email) ||
              (where.username && x.username === where.username),
          );
          return Promise.resolve(u ? this.hydrateUser(u) : null);
        },
        findFirst: ({
          where,
        }: {
          where: { OR?: Array<{ email?: string; username?: string }> };
        }) => {
          const u = this.users.find((x) =>
            where.OR?.some((c) => c.email === x.email || c.username === x.username),
          );
          return Promise.resolve(u ? this.hydrateUser(u) : null);
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const u = this.users.find((x) => x.id === where.id);
          if (!u) throw new Error('User not found');
          Object.assign(u, data);
          return Promise.resolve(this.hydrateUser(u));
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
          const rt = {
            id: data.id ?? randomUUID(),
            userId: data.userId,
            familyId: data.familyId,
            tokenHash: data.tokenHash,
            expiresAt: data.expiresAt,
            revokedAt: null,
            replacedByTokenId: null,
          };
          this.refreshTokens.push(rt);
          return Promise.resolve(rt);
        },
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: randomUUID() }),
      },
      menuCategory: {
        findUnique: ({ where }: { where: { id: string } }) => {
          const cat = this.categories.find((c) => c.id === where.id);
          return Promise.resolve(cat ? this.hydrateCategory(cat) : null);
        },
        findFirst: ({
          where,
        }: {
          where?: {
            businessId?: string;
            parentId?: string | null;
            name?: { equals?: string };
            id?: { not?: string };
          };
        } = {}) => {
          const found = this.categories.find((c) => {
            if (where?.businessId && c.businessId !== where.businessId) return false;
            if (where?.parentId !== undefined && c.parentId !== where.parentId) return false;
            if (where?.id?.not && c.id === where.id.not) return false;
            if (where?.name?.equals && c.name.toLowerCase() !== where.name.equals.toLowerCase()) {
              return false;
            }
            return true;
          });
          return Promise.resolve(found ? this.hydrateCategory(found) : null);
        },
        findMany: ({ where }: { where?: Record<string, unknown> } = {}) => {
          const list = this.categories.filter((c) => {
            if (typeof where?.businessId === 'string' && c.businessId !== where.businessId) {
              return false;
            }
            if (where?.status && c.status !== where.status) return false;
            return true;
          });
          return Promise.resolve(list.map((c) => this.hydrateCategory(c)));
        },
        count: ({ where }: { where?: { businessId?: string; status?: MenuRecordStatus } } = {}) =>
          Promise.resolve(
            this.categories.filter(
              (c) =>
                (!where?.businessId || c.businessId === where.businessId) &&
                (!where?.status || c.status === where.status),
            ).length,
          ),
        create: ({
          data,
        }: {
          data: Partial<MemCategory> & { businessId: string; name: string };
        }) => {
          const now = new Date();
          const row: MemCategory = {
            id: data.id ?? randomUUID(),
            businessId: data.businessId,
            parentId: data.parentId ?? null,
            name: data.name,
            description: data.description ?? null,
            image: data.image ?? null,
            sortOrder: data.sortOrder ?? 0,
            status: data.status ?? MenuRecordStatus.ACTIVE,
            createdAt: now,
            updatedAt: now,
          };
          this.categories.push(row);
          return Promise.resolve(this.hydrateCategory(row));
        },
        update: ({ where, data }: { where: { id: string }; data: Partial<MemCategory> }) => {
          const row = this.categories.find((c) => c.id === where.id);
          if (!row) throw new Error('Category not found');
          Object.assign(row, data, { updatedAt: new Date() });
          return Promise.resolve(this.hydrateCategory(row));
        },
        delete: ({ where }: { where: { id: string } }) => {
          const idx = this.categories.findIndex((c) => c.id === where.id);
          const [removed] = this.categories.splice(idx, 1);
          return Promise.resolve(removed);
        },
      },
      menuItem: {
        findUnique: ({ where }: { where: { id: string } }) => {
          const item = this.items.find((i) => i.id === where.id);
          return Promise.resolve(item ? this.hydrateItem(item) : null);
        },
        findFirst: ({
          where,
        }: {
          where?: { businessId?: string; sku?: string; barcode?: string; id?: { not?: string } };
        } = {}) => {
          const item = this.items.find((i) => {
            if (where?.businessId && i.businessId !== where.businessId) return false;
            if (where?.sku && i.sku !== where.sku) return false;
            if (where?.barcode && i.barcode !== where.barcode) return false;
            if (where?.id?.not && i.id === where.id.not) return false;
            return true;
          });
          return Promise.resolve(item ? this.hydrateItem(item) : null);
        },
        findMany: ({
          where,
        }: {
          where?: { businessId?: string; categoryId?: string; status?: MenuRecordStatus };
        } = {}) => {
          const list = this.items.filter((i) => {
            if (where?.businessId && i.businessId !== where.businessId) return false;
            if (where?.categoryId && i.categoryId !== where.categoryId) return false;
            if (where?.status && i.status !== where.status) return false;
            return true;
          });
          return Promise.resolve(list.map((i) => this.hydrateItem(i)));
        },
        count: ({ where }: { where?: { businessId?: string; status?: MenuRecordStatus } } = {}) =>
          Promise.resolve(
            this.items.filter(
              (i) =>
                (!where?.businessId || i.businessId === where.businessId) &&
                (!where?.status || i.status === where.status),
            ).length,
          ),
        create: ({
          data,
        }: {
          data: Partial<MemItem> & {
            businessId: string;
            categoryId: string;
            name: string;
            basePrice: Prisma.Decimal;
          };
        }) => {
          const now = new Date();
          const row: MemItem = {
            id: data.id ?? randomUUID(),
            businessId: data.businessId,
            categoryId: data.categoryId,
            name: data.name,
            description: data.description ?? null,
            image: data.image ?? null,
            imageMeta: data.imageMeta ?? null,
            sku: data.sku ?? null,
            shortCode: data.shortCode ?? null,
            barcode: data.barcode ?? null,
            itemType: data.itemType ?? MenuItemType.VEG,
            basePrice: data.basePrice,
            taxClassCode: data.taxClassCode ?? null,
            sortOrder: data.sortOrder ?? 0,
            status: data.status ?? MenuRecordStatus.ACTIVE,
            createdAt: now,
            updatedAt: now,
          };
          this.items.push(row);
          return Promise.resolve(this.hydrateItem(row));
        },
        update: ({ where, data }: { where: { id: string }; data: Partial<MemItem> }) => {
          const row = this.items.find((i) => i.id === where.id);
          if (!row) throw new Error('Item not found');
          Object.assign(row, data, { updatedAt: new Date() });
          return Promise.resolve(this.hydrateItem(row));
        },
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        delete: ({ where }: { where: { id: string } }) => {
          const idx = this.items.findIndex((i) => i.id === where.id);
          const [removed] = this.items.splice(idx, 1);
          return Promise.resolve(removed);
        },
      },
      menuItemVariant: {
        findUnique: ({ where }: { where: { id: string } }) =>
          Promise.resolve(this.variants.find((v) => v.id === where.id) ?? null),
        findFirst: ({
          where,
        }: {
          where?: { menuItemId?: string; businessId?: string; sku?: string };
        } = {}) =>
          Promise.resolve(
            this.variants.find(
              (v) =>
                (!where?.menuItemId || v.menuItemId === where.menuItemId) &&
                (!where?.businessId || v.businessId === where.businessId) &&
                (!where?.sku || v.sku === where.sku),
            ) ?? null,
          ),
        count: () => Promise.resolve(this.variants.length),
      },
      modifierGroup: {
        count: () => Promise.resolve(this.modifierGroups.length),
      },
      combo: {
        findMany: () => Promise.resolve(this.combos),
        count: () => Promise.resolve(this.combos.length),
      },
      menuChannel: {
        findUnique: ({ where }: { where: { id: string } }) =>
          Promise.resolve(this.channels.find((c) => c.id === where.id) ?? null),
        findMany: () => Promise.resolve(this.channels),
        count: () => Promise.resolve(this.channels.length),
      },
      menuChannelItem: {
        findUnique: ({
          where,
        }: {
          where: { channelId_menuItemId?: { channelId: string; menuItemId: string } };
        }) => {
          if (!where.channelId_menuItemId) return Promise.resolve(null);
          return Promise.resolve(
            this.channelItems.find(
              (ci) =>
                ci.channelId === where.channelId_menuItemId!.channelId &&
                ci.menuItemId === where.channelId_menuItemId!.menuItemId,
            ) ?? null,
          );
        },
        findMany: ({ where }: { where?: { channelId?: string } } = {}) =>
          Promise.resolve(
            this.channelItems.filter((ci) => !where?.channelId || ci.channelId === where.channelId),
          ),
      },
      menuPrice: {
        findFirst: ({
          where,
        }: {
          where: {
            businessId: string;
            menuItemId: string;
            variantId: string | null;
            outletId: string | null;
            channelId: string | null;
          };
        }) =>
          Promise.resolve(
            this.prices.find(
              (p) =>
                p.businessId === where.businessId &&
                p.menuItemId === where.menuItemId &&
                p.variantId === where.variantId &&
                p.outletId === where.outletId &&
                p.channelId === where.channelId,
            ) ?? null,
          ),
        findMany: ({ where }: { where?: { menuItemId?: string; businessId?: string } } = {}) =>
          Promise.resolve(
            this.prices.filter(
              (p) =>
                (!where?.menuItemId || p.menuItemId === where.menuItemId) &&
                (!where?.businessId || p.businessId === where.businessId),
            ),
          ),
        create: ({ data }: { data: Omit<MemPrice, 'id' | 'createdAt' | 'updatedAt'> }) => {
          const now = new Date();
          const row: MemPrice = { id: randomUUID(), ...data, createdAt: now, updatedAt: now };
          this.prices.push(row);
          return Promise.resolve(row);
        },
        update: ({ where, data }: { where: { id: string }; data: Partial<MemPrice> }) => {
          const row = this.prices.find((p) => p.id === where.id)!;
          Object.assign(row, data, { updatedAt: new Date() });
          return Promise.resolve(row);
        },
      },
      menuSchedule: {
        findMany: ({ where }: { where?: { businessId?: string } } = {}) =>
          Promise.resolve(
            this.schedules.filter((s) => !where?.businessId || s.businessId === where.businessId),
          ),
        create: ({ data }: { data: Omit<MemSchedule, 'id' | 'createdAt' | 'updatedAt'> }) => {
          const now = new Date();
          const row: MemSchedule = { id: randomUUID(), ...data, createdAt: now, updatedAt: now };
          this.schedules.push(row);
          return Promise.resolve(row);
        },
        count: () => Promise.resolve(this.schedules.length),
      },
      menuAvailability: {
        findFirst: ({
          where,
        }: {
          where: { businessId: string; outletId: string | null; menuItemId: string };
        }) =>
          Promise.resolve(
            this.availabilities.find(
              (a) =>
                a.businessId === where.businessId &&
                a.outletId === where.outletId &&
                a.menuItemId === where.menuItemId,
            ) ?? null,
          ),
        findMany: ({ where }: { where?: { menuItemId?: string } } = {}) =>
          Promise.resolve(
            this.availabilities.filter(
              (a) => !where?.menuItemId || a.menuItemId === where.menuItemId,
            ),
          ),
        create: ({ data }: { data: Omit<MemAvailability, 'id' | 'createdAt' | 'updatedAt'> }) => {
          const now = new Date();
          const row: MemAvailability = {
            id: randomUUID(),
            ...data,
            createdAt: now,
            updatedAt: now,
          };
          this.availabilities.push(row);
          return Promise.resolve(row);
        },
        update: ({ where, data }: { where: { id: string }; data: Partial<MemAvailability> }) => {
          const row = this.availabilities.find((a) => a.id === where.id)!;
          Object.assign(row, data, { updatedAt: new Date() });
          return Promise.resolve(row);
        },
      },
      outletMenu: {
        findUnique: ({ where }: { where: { outletId: string } }) => {
          const om = this.outletMenus.find((x) => x.outletId === where.outletId);
          if (!om) return Promise.resolve(null);
          return Promise.resolve({
            ...om,
            categories: this.outletMenuCategories.filter((c) => c.outletMenuId === om.id),
            items: this.outletMenuItems.filter((i) => i.outletMenuId === om.id),
          });
        },
        upsert: ({
          where,
          create,
          update,
        }: {
          where: { outletId: string };
          create: Omit<
            MemOutletMenu,
            'id' | 'createdAt' | 'updatedAt' | 'lastPublishedVersionId' | 'lastPublishedAt'
          >;
          update: Partial<MemOutletMenu>;
        }) => {
          const now = new Date();
          const existing = this.outletMenus.find((x) => x.outletId === where.outletId);
          if (existing) {
            Object.assign(existing, update, { updatedAt: now });
            return Promise.resolve(existing);
          }
          const created: MemOutletMenu = {
            id: randomUUID(),
            ...create,
            lastPublishedVersionId: null,
            lastPublishedAt: null,
            createdAt: now,
            updatedAt: now,
          };
          this.outletMenus.push(created);
          return Promise.resolve(created);
        },
      },
      outletMenuCategory: {
        upsert: ({
          where,
          create,
          update,
        }: {
          where: { outletMenuId_categoryId: { outletMenuId: string; categoryId: string } };
          create: Omit<MemOutletMenuCategory, 'id' | 'createdAt' | 'updatedAt'>;
          update: Partial<MemOutletMenuCategory>;
        }) => {
          const now = new Date();
          const existing = this.outletMenuCategories.find(
            (x) =>
              x.outletMenuId === where.outletMenuId_categoryId.outletMenuId &&
              x.categoryId === where.outletMenuId_categoryId.categoryId,
          );
          if (existing) {
            Object.assign(existing, update, { updatedAt: now });
            return Promise.resolve(existing);
          }
          const created: MemOutletMenuCategory = {
            id: randomUUID(),
            ...create,
            createdAt: now,
            updatedAt: now,
          };
          this.outletMenuCategories.push(created);
          return Promise.resolve(created);
        },
      },
      outletMenuItem: {
        findUnique: ({
          where,
        }: {
          where: { outletId_menuItemId: { outletId: string; menuItemId: string } };
        }) =>
          Promise.resolve(
            this.outletMenuItems.find(
              (x) =>
                x.outletId === where.outletId_menuItemId.outletId &&
                x.menuItemId === where.outletId_menuItemId.menuItemId,
            ) ?? null,
          ),
        upsert: ({
          where,
          create,
          update,
        }: {
          where: { outletId_menuItemId: { outletId: string; menuItemId: string } };
          create: Omit<MemOutletMenuItem, 'id' | 'createdAt' | 'updatedAt'>;
          update: Partial<MemOutletMenuItem>;
        }) => {
          const now = new Date();
          const existing = this.outletMenuItems.find(
            (x) =>
              x.outletId === where.outletId_menuItemId.outletId &&
              x.menuItemId === where.outletId_menuItemId.menuItemId,
          );
          if (existing) {
            Object.assign(existing, update, { updatedAt: now });
            return Promise.resolve(existing);
          }
          const created: MemOutletMenuItem = {
            id: randomUUID(),
            ...create,
            createdAt: now,
            updatedAt: now,
          };
          this.outletMenuItems.push(created);
          return Promise.resolve(created);
        },
      },
      menuVersion: {
        findFirst: () => Promise.resolve(this.versions[0] ?? null),
        findMany: () => Promise.resolve(this.versions),
      },
      menuImportJob: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const row = {
            id: randomUUID(),
            businessId: String(data.businessId),
            fileName: String(data.fileName),
            status: MenuImportStatus.PREVIEWED,
            totalRows: Number(data.totalRows),
            validRows: Number(data.validRows),
            errorRows: Number(data.errorRows),
            errors: (data.errors ?? null) as Prisma.JsonValue | null,
            parsedPayload: (data.parsedPayload ?? null) as Prisma.JsonValue | null,
            summary: (data.summary ?? null) as Prisma.JsonValue | null,
            createdById: (data.createdById as string | null) ?? null,
            committedAt: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          this.importJobs.push(row);
          return Promise.resolve(row);
        },
      },
    };

    return {
      ...tx,
      $transaction: async <T>(cb: (client: typeof tx) => Promise<T>): Promise<T> => cb(tx),
    };
  }
}

describe('Menu & Product Management APIs (e2e)', () => {
  let app: INestApplication<App>;
  let store: InMemoryMenuPrisma;

  const businessAId = '11100000-0000-4000-8000-000000000001';
  const businessBId = '11100000-0000-4000-8000-000000000002';
  const outletA1Id = '22200000-0000-4000-8000-000000000001';
  const outletA2Id = '22200000-0000-4000-8000-000000000002';

  const ownerAId = '33300000-0000-4000-8000-000000000001';
  const managerA1Id = '33300000-0000-4000-8000-000000000002';
  const cashierA1Id = '33300000-0000-4000-8000-000000000003';
  const ownerBId = '33300000-0000-4000-8000-000000000004';

  let ownerAToken: string;
  let managerAToken: string;
  let cashierAToken: string;
  let ownerBToken: string;

  async function loginAs(identifier: string, ip: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ identifier, password: 'TestPass@123' })
      .expect(200);
    return (res.body as { data: { accessToken: string } }).data.accessToken;
  }

  beforeAll(async () => {
    store = new InMemoryMenuPrisma();
    const now = new Date();
    const permIdByCode = new Map<string, string>();
    const roleIdByCode = new Map<string, string>();

    store.businesses.push(
      {
        id: businessAId,
        name: 'Spice Garden Group',
        code: 'SPICE_A',
        status: BusinessStatus.ACTIVE,
        isActive: true,
        createdAt: now,
      },
      {
        id: businessBId,
        name: 'Ocean Grill Group',
        code: 'OCEAN_B',
        status: BusinessStatus.ACTIVE,
        isActive: true,
        createdAt: now,
      },
    );
    store.businessSettings.push(
      { businessId: businessAId, defaultCurrency: 'INR', timezone: 'Asia/Kolkata' },
      { businessId: businessBId, defaultCurrency: 'USD', timezone: 'America/New_York' },
    );

    store.outlets.push(
      {
        id: outletA1Id,
        businessId: businessAId,
        name: 'Spice Downtown',
        code: 'SA_1',
        status: OutletStatus.ACTIVE,
        isActive: true,
        city: 'Bengaluru',
        timezone: 'Asia/Kolkata',
        createdAt: now,
      },
      {
        id: outletA2Id,
        businessId: businessAId,
        name: 'Spice Airport',
        code: 'SA_2',
        status: OutletStatus.ACTIVE,
        isActive: true,
        city: 'Bengaluru',
        timezone: 'Asia/Kolkata',
        createdAt: now,
      },
    );
    store.outletSettings.push(
      { outletId: outletA1Id, timezone: 'Asia/Kolkata' },
      { outletId: outletA2Id, timezone: 'Asia/Kolkata' },
    );

    for (const perm of SYSTEM_PERMISSIONS_CATALOG) {
      const id = randomUUID();
      permIdByCode.set(perm.code, id);
      store.permissions.push({
        id,
        code: perm.code,
        name: perm.name,
        module: perm.module,
        isSystem: perm.isSystem,
      });
    }

    for (const roleDef of SYSTEM_ROLES_CATALOG) {
      const id = randomUUID();
      roleIdByCode.set(roleDef.code, id);
      store.roles.push({
        id,
        code: roleDef.code,
        name: roleDef.name,
        scope: roleDef.scope,
        hierarchyLevel: roleDef.hierarchyLevel,
        isSystem: roleDef.isSystem,
        isActive: true,
      });
      for (const permCode of roleDef.permissions) {
        store.rolePermissions.push({
          id: randomUUID(),
          roleId: id,
          permissionId: permIdByCode.get(permCode)!,
        });
      }
    }

    const pwdHash = await hashPassword('TestPass@123');
    store.users.push(
      {
        id: ownerAId,
        name: 'Owner A',
        email: 'ownera@menu.test',
        username: 'ownera',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
      {
        id: managerA1Id,
        name: 'Manager A1',
        email: 'mgra1@menu.test',
        username: 'mgra1',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
      {
        id: cashierA1Id,
        name: 'Cashier A1',
        email: 'casha1@menu.test',
        username: 'casha1',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
      {
        id: ownerBId,
        name: 'Owner B',
        email: 'ownerb@menu.test',
        username: 'ownerb',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
    );

    store.businessUsers.push(
      { userId: ownerAId, businessId: businessAId, isOwner: true, isActive: true },
      { userId: managerA1Id, businessId: businessAId, isOwner: false, isActive: true },
      { userId: cashierA1Id, businessId: businessAId, isOwner: false, isActive: true },
      { userId: ownerBId, businessId: businessBId, isOwner: true, isActive: true },
    );
    store.userOutletAccess.push(
      { userId: managerA1Id, outletId: outletA1Id, isActive: true },
      { userId: cashierA1Id, outletId: outletA1Id, isActive: true },
    );
    store.userRoles.push(
      {
        userId: ownerAId,
        roleId: roleIdByCode.get('BUSINESS_OWNER')!,
        businessId: businessAId,
        outletId: null,
      },
      {
        userId: managerA1Id,
        roleId: roleIdByCode.get('MANAGER')!,
        businessId: businessAId,
        outletId: outletA1Id,
      },
      {
        userId: cashierA1Id,
        roleId: roleIdByCode.get('CASHIER')!,
        businessId: businessAId,
        outletId: outletA1Id,
      },
      {
        userId: ownerBId,
        roleId: roleIdByCode.get('BUSINESS_OWNER')!,
        businessId: businessBId,
        outletId: null,
      },
    );

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(store.asPrismaService())
      .compile();

    app = moduleFixture.createNestApplication<NestExpressApplication>();
    app.use(helmet());
    app.use(cookieParser());
    const cfg = app.get<AppConfig>(appConfig.KEY);
    app.setGlobalPrefix(cfg.apiPrefix);
    app.useGlobalPipes(createGlobalValidationPipe());
    setupSwagger(app, cfg);
    await app.init();

    ownerAToken = await loginAs('ownera@menu.test', '10.60.0.1');
    managerAToken = await loginAs('mgra1@menu.test', '10.60.0.2');
    cashierAToken = await loginAs('casha1@menu.test', '10.60.0.3');
    ownerBToken = await loginAs('ownerb@menu.test', '10.60.0.4');
  });

  afterAll(async () => {
    await rm(join(process.cwd(), 'storage', 'uploads', 'menu', businessAId), {
      recursive: true,
      force: true,
    });
    if (app) {
      await app.close();
    }
  });

  it('creates categories & items, rejects invalid prices & cross-tenant access, and enforces Cashier RBAC', async () => {
    const catRes = await request(app.getHttpServer())
      .post('/api/v1/menu/categories')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        businessId: businessAId,
        name: 'Starters',
        description: 'Appetizers',
      })
      .expect(201);

    const categoryId = (catRes.body as { data: { id: string } }).data.id;
    expect(categoryId).toBeDefined();

    // Negative price rejected with 400
    await request(app.getHttpServer())
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        businessId: businessAId,
        categoryId,
        name: 'Bad Price Dish',
        basePrice: '-10.00',
      })
      .expect(400);

    // Owner creates real item (including formula prefix character to test CSV export escaping later)
    const itemRes = await request(app.getHttpServer())
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        businessId: businessAId,
        categoryId,
        name: '=SUM(1,2) Special Tikka',
        sku: 'PNR-100',
        itemType: 'VEG',
        basePrice: '249.50',
        taxClassCode: 'GST_5',
      })
      .expect(201);

    const itemId = (itemRes.body as { data: { id: string; basePrice: string } }).data.id;
    expect((itemRes.body as { data: { basePrice: string } }).data.basePrice).toBe('249.50');

    // Cashier is blocked from creating, viewing back-office categories, or toggling availability
    await request(app.getHttpServer())
      .get(`/api/v1/menu/categories?businessId=${businessAId}`)
      .set('Authorization', `Bearer ${cashierAToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/menu/items/${itemId}/availability`)
      .set('Authorization', `Bearer ${cashierAToken}`)
      .send({ outletId: outletA1Id, stockStatus: 'SOLD_OUT' })
      .expect(403);

    // Cross-business Owner B cannot view or mutate Business A item
    await request(app.getHttpServer())
      .get(`/api/v1/menu/items/${itemId}`)
      .set('Authorization', `Bearer ${ownerBToken}`)
      .expect(403);

    // Manager A1 can mark item SOLD_OUT for outlet A1, but NOT business-wide or for outlet A2
    const availA1 = await request(app.getHttpServer())
      .patch(`/api/v1/menu/items/${itemId}/availability`)
      .set('Authorization', `Bearer ${managerAToken}`)
      .send({
        outletId: outletA1Id,
        stockStatus: 'SOLD_OUT',
        unavailableReason: 'Out of stock in Downtown',
      })
      .expect(200);
    expect(
      (availA1.body as { data: { isAvailable: boolean; reasonCode: string } }).data.isAvailable,
    ).toBe(false);
    expect((availA1.body as { data: { reasonCode: string } }).data.reasonCode).toBe(
      'OUTLET_SOLD_OUT',
    );

    await request(app.getHttpServer())
      .patch(`/api/v1/menu/items/${itemId}/availability`)
      .set('Authorization', `Bearer ${managerAToken}`)
      .send({ outletId: outletA2Id, stockStatus: 'SOLD_OUT' })
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/menu/items/${itemId}/availability`)
      .set('Authorization', `Bearer ${managerAToken}`)
      .send({ isManuallyEnabled: false })
      .expect(403);

    // Manager A1 can view Outlet A1 menu but not Outlet A2 menu
    await request(app.getHttpServer())
      .get(`/api/v1/outlets/${outletA1Id}/menu`)
      .set('Authorization', `Bearer ${managerAToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/outlets/${outletA2Id}/menu`)
      .set('Authorization', `Bearer ${managerAToken}`)
      .expect(403);

    // Pricing override precedence via HTTP
    await request(app.getHttpServer())
      .post(`/api/v1/menu/items/${itemId}/prices`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        outletId: outletA2Id,
        price: '279.00',
      })
      .expect(201);

    const priceRes = await request(app.getHttpServer())
      .get(`/api/v1/menu/items/${itemId}/prices?outletId=${outletA2Id}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(200);
    expect(
      (priceRes.body as { data: { resolvedPrice: { effectivePrice: string } } }).data.resolvedPrice
        .effectivePrice,
    ).toBe('279.00');

    // Spoofed executable uploaded as image/png rejected with 400; real PNG accepted
    await request(app.getHttpServer())
      .post(`/api/v1/menu/items/${itemId}/image`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .attach('file', Buffer.from('MZ\x90\x00notanimage'), {
        filename: 'evil.png',
        contentType: 'image/png',
      })
      .expect(400);

    const imgRes = await request(app.getHttpServer())
      .post(`/api/v1/menu/items/${itemId}/image`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .attach('file', VALID_1X1_PNG, {
        filename: 'tikka.png',
        contentType: 'image/png',
      })
      .expect(201);
    expect((imgRes.body as { data: { image: string } }).data.image).toContain('/uploads/menu/');

    // Formula-safe CSV export check
    const exportRes = await request(app.getHttpServer())
      .get(`/api/v1/menu/export?businessId=${businessAId}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(200);
    expect(exportRes.headers['content-type']).toContain('text/csv');
    expect(exportRes.text).toContain("'=SUM(1,2) Special Tikka");

    // Swagger spec exposes Menu endpoints and tag
    const swaggerRes = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const swaggerBody = swaggerRes.body as {
      tags: Array<{ name: string }>;
      paths: Record<string, unknown>;
    };
    expect(swaggerBody.tags.some((t) => t.name === 'Menu')).toBe(true);
    expect(swaggerBody.paths['/api/v1/menu/items']).toBeDefined();
    expect(swaggerBody.paths['/api/v1/menu/publish']).toBeDefined();
  });
});
