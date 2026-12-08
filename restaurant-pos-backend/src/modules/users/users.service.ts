import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { hashPassword } from '../../common/utils/crypto.util.js';
import { assertUserSubscriptionLimit } from '../../common/utils/subscription-limit.util.js';
import { PrismaService } from '../../database/prisma.service.js';
import { UserStatus, type Prisma } from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import {
  TenantAuthorizationService,
  type RoleAssignmentInput,
} from '../authorization/tenant-authorization.service.js';
import type { RequestMetadata } from '../permissions/permissions.service.js';
import type { AssignUserOutletsDto } from './dto/assign-user-outlets.dto.js';
import type { AssignUserRolesDto } from './dto/assign-user-roles.dto.js';
import type { CreateUserDto } from './dto/create-user.dto.js';
import type { ListUsersQueryDto } from './dto/list-users-query.dto.js';
import type { UpdateUserStatusDto } from './dto/update-user-status.dto.js';
import type { UpdateUserDto } from './dto/update-user.dto.js';
import {
  toUserResponse,
  userWithAccessInclude,
  type UserResponseDto,
  type UserWithAccess,
} from './dto/user-response.dto.js';

function deduplicateRoleAssignments(assignments: RoleAssignmentInput[]): RoleAssignmentInput[] {
  const seen = new Set<string>();
  const unique: RoleAssignmentInput[] = [];

  for (const item of assignments) {
    const key = `${item.roleId}:${item.businessId ?? ''}:${item.outletId ?? ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(item);
    }
  }

  return unique;
}

function getHighestHierarchyLevel(user: UserWithAccess): number {
  if (user.userRoles.length === 0) {
    return Number.MAX_SAFE_INTEGER;
  }

  return Math.min(...user.userRoles.map((ur) => ur.role.hierarchyLevel));
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async createUser(
    dto: CreateUserDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<UserResponseDto> {
    const email = dto.email.trim().toLowerCase();
    const username = dto.username.trim().toLowerCase();

    const existingConflict = await this.prisma.user.findFirst({
      where: {
        OR: [{ email }, { username }],
      },
      select: { email: true, username: true },
    });

    if (existingConflict) {
      if (existingConflict.email === email) {
        throw new ConflictException('A user with this email already exists');
      }
      throw new ConflictException('A user with this username already exists');
    }

    let businessIds = Array.from(new Set(dto.businessIds ?? []));
    const outletIds = Array.from(new Set(dto.outletIds ?? []));
    const roleAssignments = deduplicateRoleAssignments(dto.roleAssignments ?? []);

    if (
      !actor.isSuperAdmin &&
      businessIds.length === 0 &&
      outletIds.length === 0 &&
      roleAssignments.length === 0
    ) {
      if (actor.businesses.length === 1) {
        businessIds = [actor.businesses[0].businessId];
      } else if (actor.businesses.length > 1) {
        throw new BadRequestException(
          'businessIds is required when creating a user across multiple businesses',
        );
      } else {
        throw new ForbiddenException('You do not belong to any active business');
      }
    }

    const validated = await this.tenantAuth.validateTenantAndRoleAssignments(actor, {
      businessIds,
      outletIds,
      roleAssignments,
    });

    const effectiveBusinessIds = new Set<string>(validated.businessIds);
    for (const businessId of validated.outletBusinessMap.values()) {
      effectiveBusinessIds.add(businessId);
    }
    for (const roleAssignment of roleAssignments) {
      if (roleAssignment.businessId) {
        effectiveBusinessIds.add(roleAssignment.businessId);
      }
    }

    await assertUserSubscriptionLimit(this.prisma, effectiveBusinessIds);

    const passwordHash = await hashPassword(dto.password);

    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: dto.name.trim(),
          email,
          username,
          phone: dto.phone?.trim() ?? null,
          passwordHash,
          status: UserStatus.ACTIVE,
        },
      });

      if (effectiveBusinessIds.size > 0) {
        await tx.businessUser.createMany({
          data: Array.from(effectiveBusinessIds).map((businessId) => ({
            userId: user.id,
            businessId,
            isOwner: false,
            isActive: true,
          })),
          skipDuplicates: true,
        });
      }

      if (outletIds.length > 0) {
        await tx.userOutletAccess.createMany({
          data: outletIds.map((outletId) => ({
            userId: user.id,
            outletId,
            isActive: true,
            assignedById: actor.id,
          })),
          skipDuplicates: true,
        });
      }

      if (roleAssignments.length > 0) {
        await tx.userRole.createMany({
          data: roleAssignments.map((ra) => ({
            userId: user.id,
            roleId: ra.roleId,
            businessId: ra.businessId ?? null,
            outletId: ra.outletId ?? null,
            assignedById: actor.id,
          })),
          skipDuplicates: true,
        });
      }

      return tx.user.findUniqueOrThrow({
        where: { id: user.id },
        include: userWithAccessInclude,
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'USER.CREATED',
      targetType: 'USER',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: {
        email: created.email,
        username: created.username,
        businessCount: effectiveBusinessIds.size,
        outletCount: outletIds.length,
        roleCount: roleAssignments.length,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toUserResponse(created);
  }

  async listUsers(
    query: ListUsersQueryDto,
    actor: AuthenticatedUser,
  ): Promise<{
    items: UserResponseDto[];
    meta: { total: number; page: number; limit: number; totalPages: number };
  }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const scopedWhere = await this.tenantAuth.buildScopedUserWhere(
      actor,
      query.businessId,
      query.outletId,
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

  async getUserById(id: string, actor: AuthenticatedUser): Promise<UserResponseDto> {
    await this.tenantAuth.assertCanAccessUser(actor, id);

    const user = await this.prisma.user.findUnique({
      where: { id },
      include: userWithAccessInclude,
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return toUserResponse(user);
  }

  async updateUser(
    id: string,
    dto: UpdateUserDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<UserResponseDto> {
    await this.tenantAuth.assertCanAccessUser(actor, id);

    const existing = await this.prisma.user.findUnique({
      where: { id },
      include: userWithAccessInclude,
    });

    if (!existing) {
      throw new NotFoundException('User not found');
    }

    if (id !== actor.id) {
      this.tenantAuth.assertCanManageTargetHierarchy(actor, getHighestHierarchyLevel(existing));
    }

    const normalizedEmail = dto.email !== undefined ? dto.email.trim().toLowerCase() : undefined;
    const normalizedUsername =
      dto.username !== undefined ? dto.username.trim().toLowerCase() : undefined;

    if (normalizedEmail !== undefined && normalizedEmail !== existing.email) {
      const emailOwner = await this.prisma.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      });
      if (emailOwner && emailOwner.id !== id) {
        throw new ConflictException('A user with this email already exists');
      }
    }

    if (normalizedUsername !== undefined && normalizedUsername !== existing.username) {
      const usernameOwner = await this.prisma.user.findUnique({
        where: { username: normalizedUsername },
        select: { id: true },
      });
      if (usernameOwner && usernameOwner.id !== id) {
        throw new ConflictException('A user with this username already exists');
      }
    }

    const roleAssignments =
      dto.roleAssignments !== undefined
        ? deduplicateRoleAssignments(dto.roleAssignments)
        : undefined;
    const outletIds = dto.outletIds !== undefined ? Array.from(new Set(dto.outletIds)) : undefined;
    const businessIds =
      dto.businessIds !== undefined ? Array.from(new Set(dto.businessIds)) : undefined;

    const validated = await this.tenantAuth.validateTenantAndRoleAssignments(actor, {
      targetUserId: id,
      businessIds,
      outletIds,
      roleAssignments,
    });

    const actorBusinessIds = actor.businesses.map((b) => b.businessId);

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(normalizedEmail !== undefined ? { email: normalizedEmail } : {}),
          ...(normalizedUsername !== undefined ? { username: normalizedUsername } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone ? dto.phone.trim() : null } : {}),
        },
      });

      if (businessIds !== undefined) {
        if (actor.isSuperAdmin) {
          await tx.businessUser.deleteMany({ where: { userId: id } });
        } else {
          await tx.businessUser.deleteMany({
            where: { userId: id, businessId: { in: actorBusinessIds } },
          });
        }

        if (businessIds.length > 0) {
          await tx.businessUser.createMany({
            data: businessIds.map((businessId) => ({
              userId: id,
              businessId,
              isOwner: false,
              isActive: true,
            })),
            skipDuplicates: true,
          });
        }
      }

      if (outletIds !== undefined) {
        await this.replaceOutletAccessInTx(tx, id, actor, outletIds, validated.outletBusinessMap);
      }

      if (roleAssignments !== undefined) {
        await this.replaceUserRolesInTx(tx, id, actor, roleAssignments);
      }

      return tx.user.findUniqueOrThrow({
        where: { id },
        include: userWithAccessInclude,
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'USER.UPDATED',
      targetType: 'USER',
      targetId: updated.id,
      status: 'SUCCESS',
      metadata: {
        updatedFields: Object.keys(dto),
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toUserResponse(updated);
  }

  async updateUserStatus(
    id: string,
    dto: UpdateUserStatusDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<UserResponseDto> {
    if (id === actor.id) {
      throw new BadRequestException('You cannot change your own account status');
    }

    await this.tenantAuth.assertCanAccessUser(actor, id);

    const existing = await this.prisma.user.findUnique({
      where: { id },
      include: userWithAccessInclude,
    });

    if (!existing) {
      throw new NotFoundException('User not found');
    }

    this.tenantAuth.assertCanManageTargetHierarchy(actor, getHighestHierarchyLevel(existing));

    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: { status: dto.status },
        include: userWithAccessInclude,
      });

      if (dto.status !== UserStatus.ACTIVE) {
        await tx.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      return user;
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'USER.STATUS_CHANGED',
      targetType: 'USER',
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

    return toUserResponse(updated);
  }

  async assignRoles(
    id: string,
    dto: AssignUserRolesDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<UserResponseDto> {
    await this.tenantAuth.assertCanAccessUser(actor, id);

    const existing = await this.prisma.user.findUnique({
      where: { id },
      include: userWithAccessInclude,
    });
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    if (id !== actor.id) {
      this.tenantAuth.assertCanManageTargetHierarchy(actor, getHighestHierarchyLevel(existing));
    }

    const roleAssignments = deduplicateRoleAssignments(dto.roleAssignments);
    await this.tenantAuth.validateTenantAndRoleAssignments(actor, {
      targetUserId: id,
      roleAssignments,
    });

    const updated = await this.prisma.$transaction(async (tx) => {
      await this.replaceUserRolesInTx(tx, id, actor, roleAssignments);
      return tx.user.findUniqueOrThrow({
        where: { id },
        include: userWithAccessInclude,
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'USER.ROLES_ASSIGNED',
      targetType: 'USER',
      targetId: id,
      status: 'SUCCESS',
      metadata: { roleCount: roleAssignments.length },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toUserResponse(updated);
  }

  async assignOutlets(
    id: string,
    dto: AssignUserOutletsDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<UserResponseDto> {
    await this.tenantAuth.assertCanAccessUser(actor, id);

    const existing = await this.prisma.user.findUnique({
      where: { id },
      include: userWithAccessInclude,
    });
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    if (id !== actor.id) {
      this.tenantAuth.assertCanManageTargetHierarchy(actor, getHighestHierarchyLevel(existing));
    }

    const outletIds = Array.from(new Set(dto.outletIds));
    const validated = await this.tenantAuth.validateTenantAndRoleAssignments(actor, {
      targetUserId: id,
      outletIds,
    });

    const updated = await this.prisma.$transaction(async (tx) => {
      await this.replaceOutletAccessInTx(tx, id, actor, outletIds, validated.outletBusinessMap);
      return tx.user.findUniqueOrThrow({
        where: { id },
        include: userWithAccessInclude,
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'USER.OUTLETS_ASSIGNED',
      targetType: 'USER',
      targetId: id,
      status: 'SUCCESS',
      metadata: { outletCount: outletIds.length },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toUserResponse(updated);
  }

  private async replaceOutletAccessInTx(
    tx: Prisma.TransactionClient,
    userId: string,
    actor: AuthenticatedUser,
    outletIds: string[],
    outletBusinessMap: Map<string, string>,
  ): Promise<void> {
    if (actor.isSuperAdmin) {
      await tx.userOutletAccess.deleteMany({ where: { userId } });
    } else {
      const actorBusinessIds = actor.businesses.map((b) => b.businessId);
      const businessWideIds = actorBusinessIds.filter((bid) =>
        this.tenantAuth.hasBusinessWideAccess(actor, bid),
      );
      const actorOutletIds = actor.outlets.map((o) => o.outletId);

      await tx.userOutletAccess.deleteMany({
        where: {
          userId,
          OR: [
            ...(businessWideIds.length > 0
              ? [{ outlet: { businessId: { in: businessWideIds } } }]
              : []),
            ...(actorOutletIds.length > 0 ? [{ outletId: { in: actorOutletIds } }] : []),
          ],
        },
      });
    }

    const businessIdsFromOutlets = Array.from(new Set(outletBusinessMap.values()));
    if (businessIdsFromOutlets.length > 0) {
      await tx.businessUser.createMany({
        data: businessIdsFromOutlets.map((businessId) => ({
          userId,
          businessId,
          isOwner: false,
          isActive: true,
        })),
        skipDuplicates: true,
      });
    }

    if (outletIds.length > 0) {
      await tx.userOutletAccess.createMany({
        data: outletIds.map((outletId) => ({
          userId,
          outletId,
          isActive: true,
          assignedById: actor.id,
        })),
        skipDuplicates: true,
      });
    }
  }

  private async replaceUserRolesInTx(
    tx: Prisma.TransactionClient,
    userId: string,
    actor: AuthenticatedUser,
    roleAssignments: RoleAssignmentInput[],
  ): Promise<void> {
    if (actor.isSuperAdmin) {
      await tx.userRole.deleteMany({ where: { userId } });
    } else {
      const actorBusinessIds = actor.businesses.map((b) => b.businessId);
      await tx.userRole.deleteMany({
        where: {
          userId,
          businessId: { in: actorBusinessIds },
        },
      });
    }

    const businessIdsFromRoles = Array.from(
      new Set(roleAssignments.map((r) => r.businessId).filter((b): b is string => Boolean(b))),
    );
    if (businessIdsFromRoles.length > 0) {
      await tx.businessUser.createMany({
        data: businessIdsFromRoles.map((businessId) => ({
          userId,
          businessId,
          isOwner: false,
          isActive: true,
        })),
        skipDuplicates: true,
      });
    }

    if (roleAssignments.length > 0) {
      await tx.userRole.createMany({
        data: roleAssignments.map((ra) => ({
          userId,
          roleId: ra.roleId,
          businessId: ra.businessId ?? null,
          outletId: ra.outletId ?? null,
          assignedById: actor.id,
        })),
        skipDuplicates: true,
      });
    }
  }
}
