import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { assertOutletSubscriptionLimit } from '../../common/utils/subscription-limit.util.js';
import { PrismaService } from '../../database/prisma.service.js';
import {
  OrderRoundingMethod,
  OrderType,
  OutletOperationalStatus,
  OutletStatus,
  Prisma,
  TaxMode,
} from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import { TenantAuthorizationService } from '../authorization/tenant-authorization.service.js';
import type { PaginationMeta } from '../businesses/interfaces/business.interface.js';
import type { RequestMetadata } from '../permissions/permissions.service.js';
import type { ListUsersQueryDto } from '../users/dto/list-users-query.dto.js';
import {
  toUserResponse,
  userWithAccessInclude,
  type UserResponseDto,
} from '../users/dto/user-response.dto.js';
import type { AssignMultipleOutletsDto } from './dto/assign-multiple-outlets.dto.js';
import type { CreateOutletDto } from './dto/create-outlet.dto.js';
import type { ListOutletsQueryDto } from './dto/list-outlets-query.dto.js';
import {
  toOutletResponse,
  toOutletSettingsResponse,
  type OutletResponseDto,
  type OutletSettingsResponseDto,
  type OutletUserAssignmentResponseDto,
} from './dto/outlet-response.dto.js';
import type { UpdateOutletSettingsDto } from './dto/update-outlet-settings.dto.js';
import type { UpdateOutletStatusDto } from './dto/update-outlet-status.dto.js';
import type { UpdateOutletDto } from './dto/update-outlet.dto.js';
import { outletWithBusinessInclude } from './entities/outlet.entity.js';
import type {
  OutletUserRemovalResult,
  PaginatedOutletsResult,
  UserOutletsListResult,
} from './interfaces/outlet.interface.js';

function getHighestHierarchyLevel(userRoles: Array<{ role: { hierarchyLevel: number } }>): number {
  if (userRoles.length === 0) {
    return Number.MAX_SAFE_INTEGER;
  }
  return Math.min(...userRoles.map((ur) => ur.role.hierarchyLevel));
}

function toJsonFieldUpdate(
  value: Record<string, unknown> | null | undefined,
): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return Prisma.DbNull;
  }
  return value as Prisma.InputJsonValue;
}

@Injectable()
export class OutletsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async createOutlet(
    businessId: string,
    dto: CreateOutletDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OutletResponseDto> {
    this.tenantAuth.assertHasBusinessWideAccess(actor, businessId);

    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      include: { settings: { select: { timezone: true, defaultCurrency: true } } },
    });
    if (!business) {
      throw new NotFoundException('Business not found');
    }

    const code = dto.outletCode.trim().toUpperCase();
    const outletName = dto.outletName.trim();
    const email = dto.email !== undefined ? dto.email.trim().toLowerCase() : null;
    const timezone = dto.timezone?.trim() ?? business.settings?.timezone ?? 'Asia/Kolkata';

    const existing = await this.prisma.outlet.findUnique({
      where: {
        businessId_code: {
          businessId,
          code,
        },
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Outlet with code '${code}' already exists in this business`);
    }

    await assertOutletSubscriptionLimit(this.prisma, businessId);

    const created = await this.prisma.$transaction(async (tx) => {
      const outlet = await tx.outlet.create({
        data: {
          businessId,
          name: outletName,
          code,
          outletType: dto.outletType?.trim() ?? null,
          email,
          phone: dto.phone?.trim() ?? null,
          address: dto.address?.trim() ?? null,
          city: dto.city?.trim() ?? null,
          state: dto.state?.trim() ?? null,
          country: dto.country?.trim() ?? null,
          postalCode: dto.postalCode?.trim() ?? null,
          gstin: dto.gstin ? dto.gstin.trim().toUpperCase() : null,
          openingTime: dto.openingTime?.trim() ?? null,
          closingTime: dto.closingTime?.trim() ?? null,
          timezone,
          status: OutletStatus.ACTIVE,
          isActive: true,
        },
        include: outletWithBusinessInclude,
      });

      await tx.outletSettings.create({
        data: {
          outletId: outlet.id,
          contactEmail: email,
          contactPhone: dto.phone?.trim() ?? null,
          address: dto.address?.trim() ?? null,
          city: dto.city?.trim() ?? null,
          state: dto.state?.trim() ?? null,
          country: dto.country?.trim() ?? null,
          postalCode: dto.postalCode?.trim() ?? null,
          openingTime: dto.openingTime?.trim() ?? null,
          closingTime: dto.closingTime?.trim() ?? null,
          timezone,
          gstin: dto.gstin ? dto.gstin.trim().toUpperCase() : null,
          operationalStatus: OutletOperationalStatus.OPEN,
        },
      });

      const txWithSettings: Partial<typeof tx> = tx;

      if (typeof txWithSettings.posConfiguration?.create === 'function') {
        await txWithSettings.posConfiguration.create({
          data: {
            outletId: outlet.id,
            defaultOrderType: OrderType.DINE_IN,
            autoConfirmOrders: false,
            autoSendKot: false,
            kotPrintEnabled: true,
            receiptPrintEnabled: true,
            discountLimit: new Prisma.Decimal('10.00'),
            voidRequiresManagerPin: true,
            taxMode: TaxMode.EXCLUSIVE,
            serviceChargePercent: new Prisma.Decimal('0.00'),
            roundingMethod: OrderRoundingMethod.NONE,
            orderNumberPrefix: 'ORD',
            invoiceNumberPrefix: 'INV',
            currency: business.settings?.defaultCurrency ?? 'INR',
            locale: 'en-IN',
          },
        });
      }

      if (typeof txWithSettings.receiptTemplate?.create === 'function') {
        await txWithSettings.receiptTemplate.create({
          data: {
            outletId: outlet.id,
            templateName: 'Default Thermal Receipt',
            headerLine1: outlet.name,
            headerLine2: dto.address?.trim() ?? null,
            footerLine1: 'Thank you for dining with us!',
            showGstin: true,
            showLoyaltyBalance: false,
            showFeedbackQr: false,
            showOrderNumber: true,
            thermoPrinterWidth: 80,
            isDefault: true,
          },
        });
      }

      return outlet;
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId,
      outletId: created.id,
      action: 'OUTLET.CREATED',
      targetType: 'OUTLET',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: {
        outletCode: created.code,
        outletName: created.name,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toOutletResponse(created);
  }

  async listOutlets(
    query: ListOutletsQueryDto,
    actor: AuthenticatedUser,
    pathBusinessId?: string,
  ): Promise<PaginatedOutletsResult> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const effectiveBusinessId = pathBusinessId ?? query.businessId;
    if (effectiveBusinessId) {
      this.tenantAuth.assertCanAccessBusiness(actor, effectiveBusinessId);

      const businessExists = await this.prisma.business.findUnique({
        where: { id: effectiveBusinessId },
        select: { id: true },
      });
      if (!businessExists) {
        throw new NotFoundException('Business not found');
      }
    }

    const conditions: Prisma.OutletWhereInput[] = [];

    if (effectiveBusinessId) {
      conditions.push({ businessId: effectiveBusinessId });
    }

    if (!actor.isSuperAdmin) {
      const actorBusinessIds = actor.businesses.filter((b) => b.isActive).map((b) => b.businessId);
      const businessWideIds = actorBusinessIds.filter((bid) =>
        this.tenantAuth.hasBusinessWideAccess(actor, bid),
      );
      const assignedOutletIds = actor.outlets.filter((o) => o.isActive).map((o) => o.outletId);

      const tenantOrClauses: Prisma.OutletWhereInput[] = [];
      if (businessWideIds.length > 0) {
        tenantOrClauses.push({ businessId: { in: businessWideIds } });
      }
      if (assignedOutletIds.length > 0) {
        tenantOrClauses.push({ id: { in: assignedOutletIds } });
      }

      if (tenantOrClauses.length === 0) {
        return {
          items: [],
          meta: { total: 0, page, limit, totalPages: 1 },
        };
      }

      conditions.push({ OR: tenantOrClauses });
    }

    if (query.status) {
      conditions.push({ status: query.status });
    }

    if (query.isActive !== undefined) {
      conditions.push({ isActive: query.isActive });
    }

    if (query.outletType?.trim()) {
      conditions.push({
        outletType: { equals: query.outletType.trim(), mode: 'insensitive' },
      });
    }

    if (query.city?.trim()) {
      conditions.push({
        city: { contains: query.city.trim(), mode: 'insensitive' },
      });
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      conditions.push({
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { code: { contains: term, mode: 'insensitive' } },
          { email: { contains: term, mode: 'insensitive' } },
          { city: { contains: term, mode: 'insensitive' } },
          { gstin: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    const where: Prisma.OutletWhereInput = conditions.length > 0 ? { AND: conditions } : {};

    const [outlets, total] = await Promise.all([
      this.prisma.outlet.findMany({
        where,
        include: outletWithBusinessInclude,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.outlet.count({ where }),
    ]);

    return {
      items: outlets.map(toOutletResponse),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getOutletById(id: string, actor: AuthenticatedUser): Promise<OutletResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, id);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id },
      include: outletWithBusinessInclude,
    });

    if (!outlet) {
      throw new NotFoundException('Outlet not found');
    }

    return toOutletResponse(outlet);
  }

  async updateOutlet(
    id: string,
    dto: UpdateOutletDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OutletResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, id);

    const existing = await this.prisma.outlet.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Outlet not found');
    }

    const normalizedCode =
      dto.outletCode !== undefined ? dto.outletCode.trim().toUpperCase() : undefined;

    if (normalizedCode !== undefined && normalizedCode !== existing.code) {
      const conflict = await this.prisma.outlet.findUnique({
        where: {
          businessId_code: {
            businessId: existing.businessId,
            code: normalizedCode,
          },
        },
        select: { id: true },
      });
      if (conflict && conflict.id !== id) {
        throw new ConflictException(
          `Outlet with code '${normalizedCode}' already exists in this business`,
        );
      }
    }

    const updated = await this.prisma.outlet.update({
      where: { id },
      data: {
        ...(dto.outletName !== undefined ? { name: dto.outletName.trim() } : {}),
        ...(normalizedCode !== undefined ? { code: normalizedCode } : {}),
        ...(dto.outletType !== undefined
          ? { outletType: dto.outletType ? dto.outletType.trim() : null }
          : {}),
        ...(dto.email !== undefined
          ? { email: dto.email ? dto.email.trim().toLowerCase() : null }
          : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone ? dto.phone.trim() : null } : {}),
        ...(dto.address !== undefined ? { address: dto.address ? dto.address.trim() : null } : {}),
        ...(dto.city !== undefined ? { city: dto.city ? dto.city.trim() : null } : {}),
        ...(dto.state !== undefined ? { state: dto.state ? dto.state.trim() : null } : {}),
        ...(dto.country !== undefined ? { country: dto.country ? dto.country.trim() : null } : {}),
        ...(dto.postalCode !== undefined
          ? { postalCode: dto.postalCode ? dto.postalCode.trim() : null }
          : {}),
        ...(dto.gstin !== undefined
          ? { gstin: dto.gstin ? dto.gstin.trim().toUpperCase() : null }
          : {}),
        ...(dto.openingTime !== undefined
          ? { openingTime: dto.openingTime ? dto.openingTime.trim() : null }
          : {}),
        ...(dto.closingTime !== undefined
          ? { closingTime: dto.closingTime ? dto.closingTime.trim() : null }
          : {}),
        ...(dto.timezone !== undefined
          ? { timezone: dto.timezone ? dto.timezone.trim() : null }
          : {}),
      },
      include: outletWithBusinessInclude,
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: updated.businessId,
      outletId: updated.id,
      action: 'OUTLET.UPDATED',
      targetType: 'OUTLET',
      targetId: updated.id,
      status: 'SUCCESS',
      metadata: {
        updatedFields: Object.keys(dto),
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toOutletResponse(updated);
  }

  async updateOutletStatus(
    id: string,
    dto: UpdateOutletStatusDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OutletResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, id);

    const existing = await this.prisma.outlet.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Outlet not found');
    }

    const updated = await this.prisma.outlet.update({
      where: { id },
      data: {
        status: dto.status,
        isActive: dto.status === OutletStatus.ACTIVE,
      },
      include: outletWithBusinessInclude,
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: updated.businessId,
      outletId: updated.id,
      action: 'OUTLET.STATUS_CHANGED',
      targetType: 'OUTLET',
      targetId: updated.id,
      status: 'SUCCESS',
      metadata: {
        previousStatus: existing.status,
        newStatus: updated.status,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toOutletResponse(updated);
  }

  async getOutletSettings(
    outletId: string,
    actor: AuthenticatedUser,
  ): Promise<OutletSettingsResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      include: { settings: true },
    });

    if (!outlet) {
      throw new NotFoundException('Outlet not found');
    }

    if (outlet.settings) {
      return toOutletSettingsResponse(outlet.settings);
    }

    const initialized = await this.prisma.outletSettings.upsert({
      where: { outletId },
      update: {},
      create: {
        outletId,
        contactEmail: outlet.email,
        contactPhone: outlet.phone,
        address: outlet.address,
        city: outlet.city,
        state: outlet.state,
        country: outlet.country,
        postalCode: outlet.postalCode,
        openingTime: outlet.openingTime,
        closingTime: outlet.closingTime,
        timezone: outlet.timezone ?? 'Asia/Kolkata',
        gstin: outlet.gstin,
        operationalStatus:
          outlet.status === OutletStatus.CLOSED
            ? OutletOperationalStatus.CLOSED
            : OutletOperationalStatus.OPEN,
      },
    });

    return toOutletSettingsResponse(initialized);
  }

  async updateOutletSettings(
    outletId: string,
    dto: UpdateOutletSettingsDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OutletSettingsResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
    });

    if (!outlet) {
      throw new NotFoundException('Outlet not found');
    }

    const jsonPreferences = toJsonFieldUpdate(dto.preferences);

    const settingsUpdate: Prisma.OutletSettingsUpdateInput = {
      ...(dto.contactEmail !== undefined
        ? { contactEmail: dto.contactEmail ? dto.contactEmail.trim().toLowerCase() : null }
        : {}),
      ...(dto.contactPhone !== undefined
        ? { contactPhone: dto.contactPhone ? dto.contactPhone.trim() : null }
        : {}),
      ...(dto.address !== undefined ? { address: dto.address ? dto.address.trim() : null } : {}),
      ...(dto.city !== undefined ? { city: dto.city ? dto.city.trim() : null } : {}),
      ...(dto.state !== undefined ? { state: dto.state ? dto.state.trim() : null } : {}),
      ...(dto.country !== undefined ? { country: dto.country ? dto.country.trim() : null } : {}),
      ...(dto.postalCode !== undefined
        ? { postalCode: dto.postalCode ? dto.postalCode.trim() : null }
        : {}),
      ...(dto.openingTime !== undefined
        ? { openingTime: dto.openingTime ? dto.openingTime.trim() : null }
        : {}),
      ...(dto.closingTime !== undefined
        ? { closingTime: dto.closingTime ? dto.closingTime.trim() : null }
        : {}),
      ...(dto.timezone !== undefined ? { timezone: dto.timezone.trim() } : {}),
      ...(dto.gstin !== undefined
        ? { gstin: dto.gstin ? dto.gstin.trim().toUpperCase() : null }
        : {}),
      ...(dto.receiptFooter !== undefined
        ? { receiptFooter: dto.receiptFooter ? dto.receiptFooter.trim() : null }
        : {}),
      ...(dto.operationalStatus !== undefined ? { operationalStatus: dto.operationalStatus } : {}),
      ...(jsonPreferences !== undefined ? { preferences: jsonPreferences } : {}),
    };

    const settings = await this.prisma.outletSettings.upsert({
      where: { outletId },
      update: settingsUpdate,
      create: {
        outletId,
        contactEmail:
          dto.contactEmail !== undefined
            ? dto.contactEmail
              ? dto.contactEmail.trim().toLowerCase()
              : null
            : outlet.email,
        contactPhone:
          dto.contactPhone !== undefined
            ? dto.contactPhone
              ? dto.contactPhone.trim()
              : null
            : outlet.phone,
        address:
          dto.address !== undefined ? (dto.address ? dto.address.trim() : null) : outlet.address,
        city: dto.city !== undefined ? (dto.city ? dto.city.trim() : null) : outlet.city,
        state: dto.state !== undefined ? (dto.state ? dto.state.trim() : null) : outlet.state,
        country:
          dto.country !== undefined ? (dto.country ? dto.country.trim() : null) : outlet.country,
        postalCode:
          dto.postalCode !== undefined
            ? dto.postalCode
              ? dto.postalCode.trim()
              : null
            : outlet.postalCode,
        openingTime:
          dto.openingTime !== undefined
            ? dto.openingTime
              ? dto.openingTime.trim()
              : null
            : outlet.openingTime,
        closingTime:
          dto.closingTime !== undefined
            ? dto.closingTime
              ? dto.closingTime.trim()
              : null
            : outlet.closingTime,
        timezone: dto.timezone ? dto.timezone.trim() : (outlet.timezone ?? 'Asia/Kolkata'),
        gstin:
          dto.gstin !== undefined
            ? dto.gstin
              ? dto.gstin.trim().toUpperCase()
              : null
            : outlet.gstin,
        receiptFooter: dto.receiptFooter ? dto.receiptFooter.trim() : null,
        operationalStatus:
          dto.operationalStatus ??
          (outlet.status === OutletStatus.CLOSED
            ? OutletOperationalStatus.CLOSED
            : OutletOperationalStatus.OPEN),
        ...(jsonPreferences !== undefined ? { preferences: jsonPreferences } : {}),
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'OUTLET.SETTINGS_UPDATED',
      targetType: 'OUTLET_SETTINGS',
      targetId: settings.id,
      status: 'SUCCESS',
      metadata: {
        updatedFields: Object.keys(dto),
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toOutletSettingsResponse(settings);
  }

  async assignUserToOutlet(
    outletId: string,
    userId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OutletUserAssignmentResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true, businessId: true },
    });
    if (!outlet) {
      throw new NotFoundException('Outlet not found');
    }

    const targetUser = await this.validateTargetUserForOutletAssignment(actor, userId, [outlet]);

    const membership = targetUser.businessUsers.find(
      (bu) => bu.businessId === outlet.businessId && bu.isActive,
    );
    if (!membership) {
      throw new BadRequestException(
        'User must have an active business membership before outlet assignment',
      );
    }

    const assignment = await this.prisma.userOutletAccess.upsert({
      where: {
        userId_outletId: {
          userId,
          outletId,
        },
      },
      update: {
        isActive: true,
        assignedById: actor.id,
      },
      create: {
        userId,
        outletId,
        isActive: true,
        assignedById: actor.id,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'OUTLET.USER_ASSIGNED',
      targetType: 'USER_OUTLET_ACCESS',
      targetId: assignment.id,
      status: 'SUCCESS',
      metadata: {
        assignedUserId: userId,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return {
      ...assignment,
      businessId: outlet.businessId,
    };
  }

  async assignMultipleOutletsToUser(
    userId: string,
    dto: AssignMultipleOutletsDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<UserOutletsListResult> {
    const uniqueOutletIds = Array.from(new Set(dto.outletIds));
    const outlets = await this.prisma.outlet.findMany({
      where: { id: { in: uniqueOutletIds } },
      select: { id: true, businessId: true },
    });

    if (outlets.length !== uniqueOutletIds.length) {
      throw new BadRequestException('One or more outlet IDs do not exist');
    }

    for (const outlet of outlets) {
      await this.tenantAuth.assertCanAccessOutlet(actor, outlet.id);
    }

    const targetUser = await this.validateTargetUserForOutletAssignment(actor, userId, outlets);

    const activeBusinessIds = new Set(
      targetUser.businessUsers.filter((bu) => bu.isActive).map((bu) => bu.businessId),
    );
    for (const outlet of outlets) {
      if (!activeBusinessIds.has(outlet.businessId)) {
        throw new BadRequestException(
          `User must belong to business ${outlet.businessId} before assignment to outlet ${outlet.id}`,
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      for (const outlet of outlets) {
        await tx.userOutletAccess.upsert({
          where: {
            userId_outletId: {
              userId,
              outletId: outlet.id,
            },
          },
          update: {
            isActive: true,
            assignedById: actor.id,
          },
          create: {
            userId,
            outletId: outlet.id,
            isActive: true,
            assignedById: actor.id,
          },
        });
      }
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'OUTLET.USER_MULTI_ASSIGNED',
      targetType: 'USER',
      targetId: userId,
      status: 'SUCCESS',
      metadata: {
        outletIds: uniqueOutletIds,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return this.listUserOutlets(userId, actor);
  }

  async removeUserFromOutlet(
    outletId: string,
    userId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OutletUserRemovalResult> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true, businessId: true },
    });
    if (!outlet) {
      throw new NotFoundException('Outlet not found');
    }

    if (
      userId === actor.id &&
      !actor.isSuperAdmin &&
      !this.tenantAuth.hasBusinessWideAccess(actor, outlet.businessId)
    ) {
      throw new ForbiddenException('Users cannot modify their own outlet assignment');
    }

    const existing = await this.prisma.userOutletAccess.findUnique({
      where: {
        userId_outletId: {
          userId,
          outletId,
        },
      },
    });
    if (!existing) {
      throw new NotFoundException('User is not assigned to this outlet');
    }

    if (!actor.isSuperAdmin && userId !== actor.id) {
      await this.tenantAuth.assertCanAccessUser(actor, userId);

      const targetUser = await this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          userRoles: {
            include: { role: { select: { hierarchyLevel: true } } },
          },
        },
      });
      if (!targetUser) {
        throw new NotFoundException('User not found');
      }

      this.tenantAuth.assertCanManageTargetHierarchy(
        actor,
        getHighestHierarchyLevel(targetUser.userRoles),
      );
    }

    await this.prisma.userOutletAccess.delete({
      where: {
        userId_outletId: {
          userId,
          outletId,
        },
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'OUTLET.USER_REMOVED',
      targetType: 'USER_OUTLET_ACCESS',
      targetId: existing.id,
      status: 'SUCCESS',
      metadata: {
        removedUserId: userId,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return {
      removed: true,
      outletId,
      userId,
    };
  }

  async listOutletUsers(
    outletId: string,
    query: ListUsersQueryDto,
    actor: AuthenticatedUser,
  ): Promise<{ items: UserResponseDto[]; meta: PaginationMeta }> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true, businessId: true },
    });
    if (!outlet) {
      throw new NotFoundException('Outlet not found');
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const scopedWhere = await this.tenantAuth.buildScopedUserWhere(
      actor,
      outlet.businessId,
      outletId,
    );
    const conditions: Prisma.UserWhereInput[] = [scopedWhere];

    if (query.status) {
      conditions.push({ status: query.status });
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      conditions.push({
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { email: { contains: term, mode: 'insensitive' } },
          { username: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    const where: Prisma.UserWhereInput = { AND: conditions };

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        include: userWithAccessInclude,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: users.map(toUserResponse),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async listUserOutlets(userId: string, actor: AuthenticatedUser): Promise<UserOutletsListResult> {
    await this.tenantAuth.assertCanAccessUser(actor, userId);

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        outletAccesses: {
          where: { isActive: true },
          include: {
            outlet: {
              select: {
                id: true,
                businessId: true,
                name: true,
                code: true,
                outletType: true,
                status: true,
                city: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const accessibleAccesses = user.outletAccesses.filter((oa) => {
      if (actor.isSuperAdmin) {
        return true;
      }
      if (this.tenantAuth.hasBusinessWideAccess(actor, oa.outlet.businessId)) {
        return true;
      }
      return actor.outlets.some((ao) => ao.outletId === oa.outletId && ao.isActive);
    });

    return {
      userId: user.id,
      outlets: accessibleAccesses.map((oa) => ({
        outletId: oa.outlet.id,
        businessId: oa.outlet.businessId,
        outletName: oa.outlet.name,
        outletCode: oa.outlet.code,
        outletType: oa.outlet.outletType ?? null,
        status: oa.outlet.status,
        assignmentActive: oa.isActive,
        city: oa.outlet.city ?? null,
      })),
    };
  }

  private async validateTargetUserForOutletAssignment(
    actor: AuthenticatedUser,
    userId: string,
    outlets: Array<{ id: string; businessId: string }>,
  ) {
    if (!actor.isSuperAdmin) {
      if (userId === actor.id) {
        const hasWideOnAll = outlets.every((o) =>
          this.tenantAuth.hasBusinessWideAccess(actor, o.businessId),
        );
        if (!hasWideOnAll) {
          throw new ForbiddenException('Users cannot assign themselves unauthorized outlet access');
        }
      } else {
        await this.tenantAuth.assertCanAccessUser(actor, userId);
      }
    }

    const targetUser = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        businessUsers: {
          where: { isActive: true },
          select: { businessId: true, isActive: true },
        },
        userRoles: {
          include: {
            role: { select: { hierarchyLevel: true } },
          },
        },
      },
    });

    if (!targetUser) {
      throw new NotFoundException('User not found');
    }

    if (!actor.isSuperAdmin && userId !== actor.id) {
      this.tenantAuth.assertCanManageTargetHierarchy(
        actor,
        getHighestHierarchyLevel(targetUser.userRoles),
      );
    }

    return targetUser;
  }
}
