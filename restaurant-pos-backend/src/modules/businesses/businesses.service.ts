import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import { BusinessStatus, Prisma, RoleScope } from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import { TenantAuthorizationService } from '../authorization/tenant-authorization.service.js';
import type { RequestMetadata } from '../permissions/permissions.service.js';
import { SYSTEM_ROLE_CODES } from '../roles/constants/rbac-catalog.js';
import type { ListUsersQueryDto } from '../users/dto/list-users-query.dto.js';
import {
  toUserResponse,
  userWithAccessInclude,
  type UserResponseDto,
} from '../users/dto/user-response.dto.js';
import type { AssignBusinessUserDto } from './dto/assign-business-user.dto.js';
import {
  toBusinessResponse,
  toBusinessSettingsResponse,
  type BusinessResponseDto,
  type BusinessSettingsResponseDto,
  type BusinessUserAssignmentResponseDto,
} from './dto/business-response.dto.js';
import type { CreateBusinessDto } from './dto/create-business.dto.js';
import type { ListBusinessesQueryDto } from './dto/list-businesses-query.dto.js';
import type { UpdateBusinessSettingsDto } from './dto/update-business-settings.dto.js';
import type { UpdateBusinessStatusDto } from './dto/update-business-status.dto.js';
import type { UpdateBusinessDto } from './dto/update-business.dto.js';
import { businessWithCountsInclude } from './entities/business.entity.js';
import type {
  BusinessUserRemovalResult,
  PaginatedBusinessesResult,
  PaginationMeta,
} from './interfaces/business.interface.js';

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
export class BusinessesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async createBusiness(
    dto: CreateBusinessDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<BusinessResponseDto> {
    const code = dto.businessCode.trim().toUpperCase();
    const businessName = dto.businessName.trim();
    const email = dto.email !== undefined ? dto.email.trim().toLowerCase() : null;

    const existing = await this.prisma.business.findUnique({
      where: { code },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Business with code '${code}' already exists`);
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const business = await tx.business.create({
        data: {
          name: businessName,
          legalName: dto.legalName?.trim() ?? null,
          code,
          businessType: dto.businessType?.trim() ?? null,
          email,
          phone: dto.phone?.trim() ?? null,
          website: dto.website?.trim() ?? null,
          logo: dto.logo?.trim() ?? null,
          address: dto.address?.trim() ?? null,
          city: dto.city?.trim() ?? null,
          state: dto.state?.trim() ?? null,
          country: dto.country?.trim() ?? null,
          postalCode: dto.postalCode?.trim() ?? null,
          taxRegistrationNumber: dto.taxRegistrationNumber?.trim() ?? null,
          status: BusinessStatus.ACTIVE,
          isActive: true,
        },
        include: businessWithCountsInclude,
      });

      await tx.businessSettings.create({
        data: {
          businessId: business.id,
          displayName: businessName,
          logo: dto.logo?.trim() ?? null,
          contactEmail: email,
          contactPhone: dto.phone?.trim() ?? null,
          website: dto.website?.trim() ?? null,
          registeredAddress: dto.address?.trim() ?? null,
          city: dto.city?.trim() ?? null,
          state: dto.state?.trim() ?? null,
          country: dto.country?.trim() ?? null,
          postalCode: dto.postalCode?.trim() ?? null,
          defaultCurrency: 'INR',
          timezone: 'Asia/Kolkata',
          taxRegistrationNumber: dto.taxRegistrationNumber?.trim() ?? null,
        },
      });

      if (!actor.isSuperAdmin) {
        const isActorOwner =
          actor.roles.some((r) => r.code === SYSTEM_ROLE_CODES.BUSINESS_OWNER) ||
          actor.businesses.some((b) => b.isOwner && b.isActive);

        await tx.businessUser.create({
          data: {
            userId: actor.id,
            businessId: business.id,
            isOwner: isActorOwner,
            isActive: true,
          },
        });

        const actorBusinessRole = actor.roles
          .filter((r) => r.scope === RoleScope.BUSINESS)
          .sort((a, b) => a.hierarchyLevel - b.hierarchyLevel)[0];

        if (actorBusinessRole) {
          await tx.userRole.createMany({
            data: [
              {
                userId: actor.id,
                roleId: actorBusinessRole.id,
                businessId: business.id,
                outletId: null,
                assignedById: actor.id,
              },
            ],
            skipDuplicates: true,
          });
        }
      }

      return business;
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: created.id,
      action: 'BUSINESS.CREATED',
      targetType: 'BUSINESS',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: {
        businessCode: created.code,
        businessName: created.name,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toBusinessResponse(created);
  }

  async listBusinesses(
    query: ListBusinessesQueryDto,
    actor: AuthenticatedUser,
  ): Promise<PaginatedBusinessesResult> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const conditions: Prisma.BusinessWhereInput[] = [];

    if (!actor.isSuperAdmin) {
      const authorizedIds = actor.businesses.filter((b) => b.isActive).map((b) => b.businessId);
      if (authorizedIds.length === 0) {
        return {
          items: [],
          meta: { total: 0, page, limit, totalPages: 1 },
        };
      }
      conditions.push({ id: { in: authorizedIds } });
    }

    if (query.status) {
      conditions.push({ status: query.status });
    }

    if (query.isActive !== undefined) {
      conditions.push({ isActive: query.isActive });
    }

    if (query.businessType?.trim()) {
      conditions.push({
        businessType: { equals: query.businessType.trim(), mode: 'insensitive' },
      });
    }

    if (query.city?.trim()) {
      conditions.push({
        city: { contains: query.city.trim(), mode: 'insensitive' },
      });
    }

    if (query.country?.trim()) {
      conditions.push({
        country: { contains: query.country.trim(), mode: 'insensitive' },
      });
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      conditions.push({
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { legalName: { contains: term, mode: 'insensitive' } },
          { code: { contains: term, mode: 'insensitive' } },
          { email: { contains: term, mode: 'insensitive' } },
          { city: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    const where: Prisma.BusinessWhereInput = conditions.length > 0 ? { AND: conditions } : {};

    const [businesses, total] = await Promise.all([
      this.prisma.business.findMany({
        where,
        include: businessWithCountsInclude,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.business.count({ where }),
    ]);

    return {
      items: businesses.map(toBusinessResponse),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getBusinessById(id: string, actor: AuthenticatedUser): Promise<BusinessResponseDto> {
    this.tenantAuth.assertCanAccessBusiness(actor, id);

    const business = await this.prisma.business.findUnique({
      where: { id },
      include: businessWithCountsInclude,
    });

    if (!business) {
      throw new NotFoundException('Business not found');
    }

    return toBusinessResponse(business);
  }

  async updateBusiness(
    id: string,
    dto: UpdateBusinessDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<BusinessResponseDto> {
    this.tenantAuth.assertHasBusinessWideAccess(actor, id);

    const existing = await this.prisma.business.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Business not found');
    }

    const normalizedCode =
      dto.businessCode !== undefined ? dto.businessCode.trim().toUpperCase() : undefined;

    if (normalizedCode !== undefined && normalizedCode !== existing.code) {
      const conflict = await this.prisma.business.findUnique({
        where: { code: normalizedCode },
        select: { id: true },
      });
      if (conflict && conflict.id !== id) {
        throw new ConflictException(`Business with code '${normalizedCode}' already exists`);
      }
    }

    const updated = await this.prisma.business.update({
      where: { id },
      data: {
        ...(dto.businessName !== undefined ? { name: dto.businessName.trim() } : {}),
        ...(dto.legalName !== undefined
          ? { legalName: dto.legalName ? dto.legalName.trim() : null }
          : {}),
        ...(normalizedCode !== undefined ? { code: normalizedCode } : {}),
        ...(dto.businessType !== undefined
          ? { businessType: dto.businessType ? dto.businessType.trim() : null }
          : {}),
        ...(dto.email !== undefined
          ? { email: dto.email ? dto.email.trim().toLowerCase() : null }
          : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone ? dto.phone.trim() : null } : {}),
        ...(dto.website !== undefined ? { website: dto.website ? dto.website.trim() : null } : {}),
        ...(dto.logo !== undefined ? { logo: dto.logo ? dto.logo.trim() : null } : {}),
        ...(dto.address !== undefined ? { address: dto.address ? dto.address.trim() : null } : {}),
        ...(dto.city !== undefined ? { city: dto.city ? dto.city.trim() : null } : {}),
        ...(dto.state !== undefined ? { state: dto.state ? dto.state.trim() : null } : {}),
        ...(dto.country !== undefined ? { country: dto.country ? dto.country.trim() : null } : {}),
        ...(dto.postalCode !== undefined
          ? { postalCode: dto.postalCode ? dto.postalCode.trim() : null }
          : {}),
        ...(dto.taxRegistrationNumber !== undefined
          ? {
              taxRegistrationNumber: dto.taxRegistrationNumber
                ? dto.taxRegistrationNumber.trim()
                : null,
            }
          : {}),
      },
      include: businessWithCountsInclude,
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: updated.id,
      action: 'BUSINESS.UPDATED',
      targetType: 'BUSINESS',
      targetId: updated.id,
      status: 'SUCCESS',
      metadata: {
        updatedFields: Object.keys(dto),
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toBusinessResponse(updated);
  }

  async updateBusinessStatus(
    id: string,
    dto: UpdateBusinessStatusDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<BusinessResponseDto> {
    this.tenantAuth.assertHasBusinessWideAccess(actor, id);

    const existing = await this.prisma.business.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Business not found');
    }

    const updated = await this.prisma.business.update({
      where: { id },
      data: {
        status: dto.status,
        isActive: dto.status === BusinessStatus.ACTIVE,
      },
      include: businessWithCountsInclude,
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: updated.id,
      action: 'BUSINESS.STATUS_CHANGED',
      targetType: 'BUSINESS',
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

    return toBusinessResponse(updated);
  }

  async getBusinessSettings(
    businessId: string,
    actor: AuthenticatedUser,
  ): Promise<BusinessSettingsResponseDto> {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      include: { settings: true },
    });

    if (!business) {
      throw new NotFoundException('Business not found');
    }

    if (business.settings) {
      return toBusinessSettingsResponse(business.settings);
    }

    const initialized = await this.prisma.businessSettings.upsert({
      where: { businessId },
      update: {},
      create: {
        businessId,
        displayName: business.name,
        logo: business.logo,
        contactEmail: business.email,
        contactPhone: business.phone,
        website: business.website,
        registeredAddress: business.address,
        city: business.city,
        state: business.state,
        country: business.country,
        postalCode: business.postalCode,
        defaultCurrency: 'INR',
        timezone: 'Asia/Kolkata',
        taxRegistrationNumber: business.taxRegistrationNumber,
      },
    });

    return toBusinessSettingsResponse(initialized);
  }

  async updateBusinessSettings(
    businessId: string,
    dto: UpdateBusinessSettingsDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<BusinessSettingsResponseDto> {
    this.tenantAuth.assertHasBusinessWideAccess(actor, businessId);

    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
    });

    if (!business) {
      throw new NotFoundException('Business not found');
    }

    const jsonPreferences = toJsonFieldUpdate(dto.preferences);

    const settingsUpdate: Prisma.BusinessSettingsUpdateInput = {
      ...(dto.displayName !== undefined
        ? { displayName: dto.displayName ? dto.displayName.trim() : null }
        : {}),
      ...(dto.logo !== undefined ? { logo: dto.logo ? dto.logo.trim() : null } : {}),
      ...(dto.contactEmail !== undefined
        ? { contactEmail: dto.contactEmail ? dto.contactEmail.trim().toLowerCase() : null }
        : {}),
      ...(dto.contactPhone !== undefined
        ? { contactPhone: dto.contactPhone ? dto.contactPhone.trim() : null }
        : {}),
      ...(dto.website !== undefined ? { website: dto.website ? dto.website.trim() : null } : {}),
      ...(dto.registeredAddress !== undefined
        ? { registeredAddress: dto.registeredAddress ? dto.registeredAddress.trim() : null }
        : {}),
      ...(dto.city !== undefined ? { city: dto.city ? dto.city.trim() : null } : {}),
      ...(dto.state !== undefined ? { state: dto.state ? dto.state.trim() : null } : {}),
      ...(dto.country !== undefined ? { country: dto.country ? dto.country.trim() : null } : {}),
      ...(dto.postalCode !== undefined
        ? { postalCode: dto.postalCode ? dto.postalCode.trim() : null }
        : {}),
      ...(dto.defaultCurrency !== undefined
        ? { defaultCurrency: dto.defaultCurrency.trim().toUpperCase() }
        : {}),
      ...(dto.timezone !== undefined ? { timezone: dto.timezone.trim() } : {}),
      ...(dto.taxRegistrationNumber !== undefined
        ? {
            taxRegistrationNumber: dto.taxRegistrationNumber
              ? dto.taxRegistrationNumber.trim()
              : null,
          }
        : {}),
      ...(dto.taxRegistrationLabel !== undefined
        ? {
            taxRegistrationLabel: dto.taxRegistrationLabel ? dto.taxRegistrationLabel.trim() : null,
          }
        : {}),
      ...(jsonPreferences !== undefined ? { preferences: jsonPreferences } : {}),
    };

    const settings = await this.prisma.businessSettings.upsert({
      where: { businessId },
      update: settingsUpdate,
      create: {
        businessId,
        displayName:
          dto.displayName !== undefined
            ? dto.displayName
              ? dto.displayName.trim()
              : null
            : business.name,
        logo: dto.logo !== undefined ? (dto.logo ? dto.logo.trim() : null) : business.logo,
        contactEmail:
          dto.contactEmail !== undefined
            ? dto.contactEmail
              ? dto.contactEmail.trim().toLowerCase()
              : null
            : business.email,
        contactPhone:
          dto.contactPhone !== undefined
            ? dto.contactPhone
              ? dto.contactPhone.trim()
              : null
            : business.phone,
        website:
          dto.website !== undefined ? (dto.website ? dto.website.trim() : null) : business.website,
        registeredAddress:
          dto.registeredAddress !== undefined
            ? dto.registeredAddress
              ? dto.registeredAddress.trim()
              : null
            : business.address,
        city: dto.city !== undefined ? (dto.city ? dto.city.trim() : null) : business.city,
        state: dto.state !== undefined ? (dto.state ? dto.state.trim() : null) : business.state,
        country:
          dto.country !== undefined ? (dto.country ? dto.country.trim() : null) : business.country,
        postalCode:
          dto.postalCode !== undefined
            ? dto.postalCode
              ? dto.postalCode.trim()
              : null
            : business.postalCode,
        defaultCurrency: dto.defaultCurrency ? dto.defaultCurrency.trim().toUpperCase() : 'INR',
        timezone: dto.timezone ? dto.timezone.trim() : 'Asia/Kolkata',
        taxRegistrationNumber:
          dto.taxRegistrationNumber !== undefined
            ? dto.taxRegistrationNumber
              ? dto.taxRegistrationNumber.trim()
              : null
            : business.taxRegistrationNumber,
        taxRegistrationLabel: dto.taxRegistrationLabel ? dto.taxRegistrationLabel.trim() : null,
        ...(jsonPreferences !== undefined ? { preferences: jsonPreferences } : {}),
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId,
      action: 'BUSINESS.SETTINGS_UPDATED',
      targetType: 'BUSINESS_SETTINGS',
      targetId: settings.id,
      status: 'SUCCESS',
      metadata: {
        updatedFields: Object.keys(dto),
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toBusinessSettingsResponse(settings);
  }

  async listBusinessUsers(
    businessId: string,
    query: ListUsersQueryDto,
    actor: AuthenticatedUser,
  ): Promise<{ items: UserResponseDto[]; meta: PaginationMeta }> {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { id: true },
    });
    if (!business) {
      throw new NotFoundException('Business not found');
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const scopedWhere = await this.tenantAuth.buildScopedUserWhere(actor, businessId);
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

  async assignUserToBusiness(
    businessId: string,
    userId: string,
    dto: AssignBusinessUserDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<BusinessUserAssignmentResponseDto> {
    this.tenantAuth.assertHasBusinessWideAccess(actor, businessId);

    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { id: true },
    });
    if (!business) {
      throw new NotFoundException('Business not found');
    }

    const targetUser = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        userRoles: {
          include: {
            role: { select: { hierarchyLevel: true, code: true } },
          },
        },
      },
    });
    if (!targetUser) {
      throw new NotFoundException('User not found');
    }

    if (!actor.isSuperAdmin) {
      if (userId !== actor.id) {
        await this.tenantAuth.assertCanAccessUser(actor, userId);
        this.tenantAuth.assertCanManageTargetHierarchy(
          actor,
          getHighestHierarchyLevel(targetUser.userRoles),
        );
      }

      if (dto.isOwner === true && !this.tenantAuth.isBusinessOwner(actor, businessId)) {
        throw new ForbiddenException(
          'Only a business owner or super admin can grant owner privileges',
        );
      }
    }

    const membership = await this.prisma.businessUser.upsert({
      where: {
        userId_businessId: {
          userId,
          businessId,
        },
      },
      update: {
        isActive: true,
        ...(dto.isOwner !== undefined ? { isOwner: dto.isOwner } : {}),
      },
      create: {
        userId,
        businessId,
        isOwner: dto.isOwner ?? false,
        isActive: true,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId,
      action: 'BUSINESS.USER_ASSIGNED',
      targetType: 'BUSINESS_USER',
      targetId: membership.id,
      status: 'SUCCESS',
      metadata: {
        assignedUserId: userId,
        isOwner: membership.isOwner,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return membership;
  }

  async removeUserFromBusiness(
    businessId: string,
    userId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<BusinessUserRemovalResult> {
    this.tenantAuth.assertHasBusinessWideAccess(actor, businessId);

    if (userId === actor.id) {
      throw new BadRequestException('You cannot remove your own business membership');
    }

    const existingMembership = await this.prisma.businessUser.findUnique({
      where: {
        userId_businessId: {
          userId,
          businessId,
        },
      },
    });

    if (!existingMembership) {
      throw new NotFoundException('User is not assigned to this business');
    }

    const targetUser = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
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

    if (!actor.isSuperAdmin) {
      this.tenantAuth.assertCanManageTargetHierarchy(
        actor,
        getHighestHierarchyLevel(targetUser.userRoles),
      );

      if (existingMembership.isOwner && !this.tenantAuth.isBusinessOwner(actor, businessId)) {
        throw new ForbiddenException(
          'Only a business owner or super admin can remove a business owner',
        );
      }
    }

    if (existingMembership.isOwner) {
      const activeOwnersCount = await this.prisma.businessUser.count({
        where: { businessId, isOwner: true, isActive: true },
      });
      if (activeOwnersCount <= 1) {
        throw new BadRequestException('Cannot remove the last active owner of a business');
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.businessUser.delete({
        where: {
          userId_businessId: {
            userId,
            businessId,
          },
        },
      });

      await tx.userOutletAccess.deleteMany({
        where: {
          userId,
          outlet: { businessId },
        },
      });

      await tx.userRole.deleteMany({
        where: {
          userId,
          businessId,
        },
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId,
      action: 'BUSINESS.USER_REMOVED',
      targetType: 'BUSINESS_USER',
      targetId: existingMembership.id,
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
      businessId,
      userId,
    };
  }
}
