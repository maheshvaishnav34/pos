import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AuthenticatedBusinessSummary,
  AuthenticatedOutletSummary,
  AuthenticatedRoleSummary,
  AuthenticatedUser,
} from '../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import {
  BusinessStatus,
  OutletStatus,
  RoleScope,
  type Prisma,
} from '../../generated/prisma/client.js';
import { SYSTEM_ROLE_CODES } from '../roles/constants/rbac-catalog.js';

export interface RoleAssignmentInput {
  roleId: string;
  businessId?: string | null;
  outletId?: string | null;
}

export interface LoadedUserContext {
  user: AuthenticatedUser;
  passwordChangedAt: Date | null;
}

function isInvalidDatabaseUuidError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const errObj = error as unknown as {
    code?: unknown;
    meta?: { driverAdapterError?: { cause?: { kind?: unknown; originalCode?: unknown } } };
    cause?: { code?: unknown };
  };

  if (errObj.code === 'P2023' || errObj.code === 'P2007' || errObj.code === '22P02') {
    return true;
  }

  const adapterCause = errObj.meta?.driverAdapterError?.cause;
  if (adapterCause?.originalCode === '22P02' || adapterCause?.kind === 'InvalidInputValue') {
    return true;
  }

  if (errObj.cause?.code === '22P02') {
    return true;
  }

  return error.message.toLowerCase().includes('invalid input syntax for type uuid');
}

@Injectable()
export class TenantAuthorizationService {
  constructor(private readonly prisma: PrismaService) {}

  async loadAuthenticatedUser(userId: string): Promise<LoadedUserContext | null> {
    const userRecord = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        businessUsers: {
          where: { isActive: true },
          include: {
            business: {
              select: { id: true, isActive: true, status: true },
            },
          },
        },
        outletAccesses: {
          where: { isActive: true },
          include: {
            outlet: {
              select: { id: true, businessId: true, isActive: true, status: true },
            },
          },
        },
        userRoles: {
          include: {
            role: {
              include: {
                rolePermissions: {
                  include: {
                    permission: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!userRecord) {
      return null;
    }

    const activeRoles: AuthenticatedRoleSummary[] = [];
    const permissionSet = new Set<string>();
    let isSuperAdmin = false;
    let highestHierarchyLevel = Number.MAX_SAFE_INTEGER;

    for (const assignment of userRecord.userRoles) {
      const role = assignment.role;
      if (!role.isActive) {
        continue;
      }

      if (role.code === SYSTEM_ROLE_CODES.SUPER_ADMIN) {
        isSuperAdmin = true;
      }

      if (role.hierarchyLevel < highestHierarchyLevel) {
        highestHierarchyLevel = role.hierarchyLevel;
      }

      activeRoles.push({
        id: role.id,
        code: role.code,
        name: role.name,
        scope: role.scope,
        hierarchyLevel: role.hierarchyLevel,
        businessId: assignment.businessId,
        outletId: assignment.outletId,
      });

      for (const rp of role.rolePermissions) {
        permissionSet.add(rp.permission.code);
      }
    }

    const businesses: AuthenticatedBusinessSummary[] = userRecord.businessUsers
      .filter((bu) => bu.isActive)
      .map((bu) => ({
        businessId: bu.businessId,
        isOwner: bu.isOwner,
        isActive: bu.isActive,
        businessIsActive: bu.business.isActive,
        businessStatus:
          bu.business.status ??
          (bu.business.isActive ? BusinessStatus.ACTIVE : BusinessStatus.INACTIVE),
      }));

    const outlets: AuthenticatedOutletSummary[] = userRecord.outletAccesses
      .filter((oa) => oa.isActive)
      .map((oa) => ({
        outletId: oa.outletId,
        businessId: oa.outlet.businessId,
        isActive: oa.isActive,
        outletIsActive: oa.outlet.isActive,
        outletStatus:
          oa.outlet.status ?? (oa.outlet.isActive ? OutletStatus.ACTIVE : OutletStatus.INACTIVE),
      }));

    return {
      user: {
        id: userRecord.id,
        name: userRecord.name,
        email: userRecord.email,
        username: userRecord.username,
        phone: userRecord.phone,
        status: userRecord.status,
        isSuperAdmin,
        highestHierarchyLevel,
        roles: activeRoles,
        permissions: Array.from(permissionSet).sort(),
        businesses,
        outlets,
      },
      passwordChangedAt: userRecord.passwordChangedAt,
    };
  }

  hasBusinessWideAccess(actor: AuthenticatedUser, businessId: string): boolean {
    if (actor.isSuperAdmin) {
      return true;
    }

    const member = actor.businesses.find((b) => b.businessId === businessId && b.isActive);
    if (!member) {
      return false;
    }

    if (member.isOwner) {
      return true;
    }

    return actor.roles.some(
      (role) =>
        role.scope === RoleScope.BUSINESS &&
        (role.businessId === null || role.businessId === businessId),
    );
  }

  assertCanAccessBusiness(actor: AuthenticatedUser, businessId: string): void {
    if (actor.isSuperAdmin) {
      return;
    }

    const hasAccess = actor.businesses.some((b) => b.businessId === businessId && b.isActive);
    if (!hasAccess) {
      throw new ForbiddenException('Access denied for the requested business');
    }
  }

  assertHasBusinessWideAccess(actor: AuthenticatedUser, businessId: string): void {
    this.assertCanAccessBusiness(actor, businessId);
    if (!this.hasBusinessWideAccess(actor, businessId)) {
      throw new ForbiddenException('Business-wide authorization is required for this operation');
    }
  }

  isBusinessOwner(actor: AuthenticatedUser, businessId: string): boolean {
    if (actor.isSuperAdmin) {
      return true;
    }
    return actor.businesses.some((b) => b.businessId === businessId && b.isActive && b.isOwner);
  }

  async assertCanAccessOutlet(actor: AuthenticatedUser, outletId: string): Promise<void> {
    if (actor.isSuperAdmin) {
      return;
    }

    let outlet: { id: string; businessId: string; isActive: boolean } | null;
    try {
      outlet = await this.prisma.outlet.findUnique({
        where: { id: outletId },
        select: { id: true, businessId: true, isActive: true },
      });
    } catch (error) {
      if (isInvalidDatabaseUuidError(error)) {
        throw new BadRequestException('Invalid outlet identifier format');
      }
      throw error;
    }

    if (!outlet) {
      throw new NotFoundException('Outlet not found');
    }

    this.assertCanAccessBusiness(actor, outlet.businessId);

    if (this.hasBusinessWideAccess(actor, outlet.businessId)) {
      return;
    }

    const hasExplicitOutletAccess = actor.outlets.some(
      (oa) => oa.outletId === outlet.id && oa.isActive,
    );

    if (!hasExplicitOutletAccess) {
      throw new ForbiddenException('Access denied for the requested outlet');
    }
  }

  async assertCanAccessUser(actor: AuthenticatedUser, targetUserId: string): Promise<void> {
    if (actor.isSuperAdmin || actor.id === targetUserId) {
      return;
    }

    let target: {
      id: string;
      businessUsers: Array<{ businessId: string }>;
      outletAccesses: Array<{ outletId: string; outlet: { businessId: string } }>;
      userRoles: Array<{ role: { hierarchyLevel: number; code: string } }>;
    } | null;
    try {
      target = await this.prisma.user.findUnique({
        where: { id: targetUserId },
        select: {
          id: true,
          businessUsers: {
            where: { isActive: true },
            select: { businessId: true },
          },
          outletAccesses: {
            where: { isActive: true },
            select: {
              outletId: true,
              outlet: { select: { businessId: true } },
            },
          },
          userRoles: {
            include: {
              role: { select: { hierarchyLevel: true, code: true } },
            },
          },
        },
      });
    } catch (error) {
      if (isInvalidDatabaseUuidError(error)) {
        throw new BadRequestException('Invalid user identifier format');
      }
      throw error;
    }

    if (!target) {
      throw new NotFoundException('User not found');
    }

    const actorBusinessIds = new Set(actor.businesses.map((b) => b.businessId));
    const sharedBusinessIds = target.businessUsers
      .map((bu) => bu.businessId)
      .filter((bid) => actorBusinessIds.has(bid));

    if (sharedBusinessIds.length === 0) {
      throw new ForbiddenException('Cannot access user from another business');
    }

    const hasBusinessWideOverShared = sharedBusinessIds.some((bid) =>
      this.hasBusinessWideAccess(actor, bid),
    );

    if (hasBusinessWideOverShared) {
      return;
    }

    const actorOutletIds = new Set(actor.outlets.map((o) => o.outletId));
    const targetOutletsInSharedBusinesses = target.outletAccesses.filter((oa) =>
      sharedBusinessIds.includes(oa.outlet.businessId),
    );

    const sharesOutlet = targetOutletsInSharedBusinesses.some((oa) =>
      actorOutletIds.has(oa.outletId),
    );
    if (!sharesOutlet) {
      throw new ForbiddenException('Cannot access user outside your assigned outlets');
    }
  }

  assertCanManageTargetHierarchy(
    actor: AuthenticatedUser,
    targetHighestHierarchyLevel: number,
  ): void {
    if (actor.isSuperAdmin) {
      return;
    }

    if (targetHighestHierarchyLevel <= actor.highestHierarchyLevel) {
      throw new ForbiddenException(
        'Insufficient privilege hierarchy to manage a user or role at equal or higher level',
      );
    }
  }

  async validateTenantAndRoleAssignments(
    actor: AuthenticatedUser,
    options: {
      targetUserId?: string;
      businessIds?: string[];
      outletIds?: string[];
      roleAssignments?: RoleAssignmentInput[];
    },
  ): Promise<{
    businessIds: string[];
    outletBusinessMap: Map<string, string>;
  }> {
    const requestedBusinessIds = Array.from(new Set(options.businessIds ?? []));
    const requestedOutletIds = Array.from(new Set(options.outletIds ?? []));
    const requestedRoles = options.roleAssignments ?? [];

    if (requestedBusinessIds.length > 0) {
      const businesses = await this.prisma.business.findMany({
        where: { id: { in: requestedBusinessIds } },
        select: { id: true, isActive: true },
      });

      if (businesses.length !== requestedBusinessIds.length) {
        throw new BadRequestException('One or more business IDs do not exist');
      }

      for (const businessId of requestedBusinessIds) {
        this.assertCanAccessBusiness(actor, businessId);
      }
    }

    const outletBusinessMap = new Map<string, string>();
    const allReferencedOutletIds = new Set<string>(requestedOutletIds);
    for (const assignment of requestedRoles) {
      if (assignment.outletId) {
        allReferencedOutletIds.add(assignment.outletId);
      }
    }

    if (allReferencedOutletIds.size > 0) {
      const outletIdList = Array.from(allReferencedOutletIds);
      const outlets = await this.prisma.outlet.findMany({
        where: { id: { in: outletIdList } },
        select: { id: true, businessId: true, isActive: true },
      });

      if (outlets.length !== outletIdList.length) {
        throw new BadRequestException('One or more outlet IDs do not exist');
      }

      for (const outlet of outlets) {
        outletBusinessMap.set(outlet.id, outlet.businessId);
        await this.assertCanAccessOutlet(actor, outlet.id);

        if (requestedBusinessIds.length > 0 && !requestedBusinessIds.includes(outlet.businessId)) {
          throw new BadRequestException(
            `Outlet ${outlet.id} does not belong to the assigned business`,
          );
        }
      }
    }

    if (requestedRoles.length > 0) {
      const uniqueRoleIds = Array.from(new Set(requestedRoles.map((r) => r.roleId)));
      const roles = await this.prisma.role.findMany({
        where: { id: { in: uniqueRoleIds }, isActive: true },
        include: {
          rolePermissions: {
            include: { permission: { select: { code: true } } },
          },
        },
      });

      if (roles.length !== uniqueRoleIds.length) {
        throw new BadRequestException('One or more assigned roles do not exist or are inactive');
      }

      const roleMap = new Map(roles.map((r) => [r.id, r]));
      const actorPermissions = new Set(actor.permissions);

      for (const assignment of requestedRoles) {
        const role = roleMap.get(assignment.roleId);
        if (!role) {
          throw new BadRequestException('Invalid role assignment');
        }

        if (!actor.isSuperAdmin) {
          if (role.scope === RoleScope.PLATFORM || role.code === SYSTEM_ROLE_CODES.SUPER_ADMIN) {
            throw new ForbiddenException('Only a super admin can assign platform-level roles');
          }

          if (role.hierarchyLevel <= actor.highestHierarchyLevel) {
            throw new ForbiddenException(
              `Cannot assign role ${role.code}: equal or higher privilege than your role`,
            );
          }

          if (options.targetUserId && options.targetUserId === actor.id) {
            throw new ForbiddenException(
              'Users cannot modify or elevate their own role assignments',
            );
          }

          const hasAllRolePermissions = role.rolePermissions.every((rp) =>
            actorPermissions.has(rp.permission.code),
          );
          if (!hasAllRolePermissions) {
            throw new ForbiddenException(
              `Cannot assign role ${role.code}: grants permissions you do not hold`,
            );
          }

          if (!assignment.businessId) {
            throw new BadRequestException(
              `businessId is required when assigning role ${role.code}`,
            );
          }
        }

        if (assignment.businessId) {
          this.assertCanAccessBusiness(actor, assignment.businessId);
        }

        if (assignment.outletId) {
          const outletBusinessId = outletBusinessMap.get(assignment.outletId);
          if (assignment.businessId && outletBusinessId !== assignment.businessId) {
            throw new BadRequestException(
              'Assigned role outletId does not belong to the specified businessId',
            );
          }
        }
      }
    }

    return {
      businessIds: requestedBusinessIds,
      outletBusinessMap,
    };
  }

  async buildScopedUserWhere(
    actor: AuthenticatedUser,
    requestedBusinessId?: string,
    requestedOutletId?: string,
  ): Promise<Prisma.UserWhereInput> {
    if (requestedBusinessId) {
      this.assertCanAccessBusiness(actor, requestedBusinessId);
    }

    if (requestedOutletId) {
      await this.assertCanAccessOutlet(actor, requestedOutletId);
    }

    const filters: Prisma.UserWhereInput[] = [];

    if (requestedBusinessId) {
      filters.push({
        businessUsers: {
          some: { businessId: requestedBusinessId, isActive: true },
        },
      });
    }

    if (requestedOutletId) {
      filters.push({
        outletAccesses: {
          some: { outletId: requestedOutletId, isActive: true },
        },
      });
    }

    if (!actor.isSuperAdmin) {
      const actorBusinessIds = actor.businesses.map((b) => b.businessId);
      if (actorBusinessIds.length === 0) {
        return { id: { in: [] } };
      }

      const businessWideIds = actorBusinessIds.filter((bid) =>
        this.hasBusinessWideAccess(actor, bid),
      );
      const outletScopedBusinessIds = actorBusinessIds.filter(
        (bid) => !this.hasBusinessWideAccess(actor, bid),
      );
      const actorOutletIds = actor.outlets.map((o) => o.outletId);

      const tenantOrClauses: Prisma.UserWhereInput[] = [];
      if (businessWideIds.length > 0) {
        tenantOrClauses.push({
          businessUsers: {
            some: { businessId: { in: businessWideIds }, isActive: true },
          },
        });
      }

      if (outletScopedBusinessIds.length > 0 && actorOutletIds.length > 0) {
        tenantOrClauses.push({
          AND: [
            {
              businessUsers: {
                some: { businessId: { in: outletScopedBusinessIds }, isActive: true },
              },
            },
            {
              outletAccesses: {
                some: { outletId: { in: actorOutletIds }, isActive: true },
              },
            },
          ],
        });
      }

      if (tenantOrClauses.length === 0) {
        return { id: { in: [] } };
      }

      filters.push({ OR: tenantOrClauses });
    }

    return filters.length > 0 ? { AND: filters } : {};
  }
}
