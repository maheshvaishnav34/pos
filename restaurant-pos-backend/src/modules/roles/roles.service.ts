import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import { RoleScope, type Prisma } from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import { TenantAuthorizationService } from '../authorization/tenant-authorization.service.js';
import type { RequestMetadata } from '../permissions/permissions.service.js';
import { SYSTEM_ROLE_CODES } from './constants/rbac-catalog.js';
import {
  PermissionAssignmentMode,
  type AssignRolePermissionsDto,
} from './dto/assign-role-permissions.dto.js';
import type { CreateRoleDto } from './dto/create-role.dto.js';
import type { ListRolesQueryDto } from './dto/list-roles-query.dto.js';
import type { RoleResponseDto } from './dto/role-response.dto.js';
import type { UpdateRoleDto } from './dto/update-role.dto.js';

const roleWithPermissionsInclude = {
  rolePermissions: {
    include: {
      permission: true,
    },
    orderBy: {
      permission: {
        code: 'asc' as const,
      },
    },
  },
} satisfies Prisma.RoleInclude;

type RoleWithPermissions = Prisma.RoleGetPayload<{
  include: typeof roleWithPermissionsInclude;
}>;

function mapRoleToDto(role: RoleWithPermissions): RoleResponseDto {
  return {
    id: role.id,
    code: role.code,
    name: role.name,
    description: role.description,
    scope: role.scope,
    hierarchyLevel: role.hierarchyLevel,
    isSystem: role.isSystem,
    isActive: role.isActive,
    permissions: role.rolePermissions.map((rp) => rp.permission),
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
  };
}

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async createRole(
    dto: CreateRoleDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<RoleResponseDto> {
    const code = dto.code.trim().toUpperCase();
    const scope = dto.scope ?? RoleScope.OUTLET;
    const hierarchyLevel = dto.hierarchyLevel ?? 50;

    if (!actor.isSuperAdmin) {
      if (scope === RoleScope.PLATFORM || code === SYSTEM_ROLE_CODES.SUPER_ADMIN) {
        throw new ForbiddenException('Only a super admin can create platform-level roles');
      }

      if (hierarchyLevel <= actor.highestHierarchyLevel) {
        throw new ForbiddenException(
          'Cannot create a role with equal or higher privilege hierarchy than your own',
        );
      }
    }

    const existing = await this.prisma.role.findUnique({
      where: { code },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Role with code '${code}' already exists`);
    }

    const uniquePermissionIds = Array.from(new Set(dto.permissionIds ?? []));
    if (uniquePermissionIds.length > 0) {
      await this.validatePermissionsForActor(uniquePermissionIds, actor);
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const role = await tx.role.create({
        data: {
          code,
          name: dto.name.trim(),
          description: dto.description?.trim() ?? null,
          scope,
          hierarchyLevel,
          isSystem: false,
          isActive: true,
        },
      });

      if (uniquePermissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: uniquePermissionIds.map((permissionId) => ({
            roleId: role.id,
            permissionId,
          })),
          skipDuplicates: true,
        });
      }

      return tx.role.findUniqueOrThrow({
        where: { id: role.id },
        include: roleWithPermissionsInclude,
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'ROLE.CREATED',
      targetType: 'ROLE',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: {
        code: created.code,
        scope: created.scope,
        hierarchyLevel: created.hierarchyLevel,
        permissionCount: uniquePermissionIds.length,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return mapRoleToDto(created);
  }

  async listRoles(query: ListRolesQueryDto): Promise<{
    items: RoleResponseDto[];
    meta: { total: number; page: number; limit: number; totalPages: number };
  }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const skip = (page - 1) * limit;

    const where: Prisma.RoleWhereInput = {};

    if (query.scope) {
      where.scope = query.scope;
    }

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { code: { contains: term, mode: 'insensitive' } },
        { name: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [roles, total] = await Promise.all([
      this.prisma.role.findMany({
        where,
        include: roleWithPermissionsInclude,
        orderBy: [{ hierarchyLevel: 'asc' }, { code: 'asc' }],
        skip,
        take: limit,
      }),
      this.prisma.role.count({ where }),
    ]);

    return {
      items: roles.map(mapRoleToDto),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getRoleById(id: string): Promise<RoleResponseDto> {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: roleWithPermissionsInclude,
    });

    if (!role) {
      throw new NotFoundException('Role not found');
    }

    return mapRoleToDto(role);
  }

  async updateRole(
    id: string,
    dto: UpdateRoleDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<RoleResponseDto> {
    const existing = await this.prisma.role.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Role not found');
    }

    this.tenantAuth.assertCanManageTargetHierarchy(actor, existing.hierarchyLevel);

    if (existing.isSystem) {
      if (dto.isActive === false && existing.code === SYSTEM_ROLE_CODES.SUPER_ADMIN) {
        throw new ForbiddenException('Cannot deactivate the SUPER_ADMIN system role');
      }
      if (dto.hierarchyLevel !== undefined && dto.hierarchyLevel !== existing.hierarchyLevel) {
        throw new ForbiddenException('Cannot alter hierarchy level of a system-critical role');
      }
    }

    if (dto.hierarchyLevel !== undefined && !actor.isSuperAdmin) {
      if (dto.hierarchyLevel <= actor.highestHierarchyLevel) {
        throw new ForbiddenException(
          'Cannot set role hierarchy equal to or higher than your own role',
        );
      }
    }

    const updated = await this.prisma.role.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.hierarchyLevel !== undefined ? { hierarchyLevel: dto.hierarchyLevel } : {}),
      },
      include: roleWithPermissionsInclude,
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'ROLE.UPDATED',
      targetType: 'ROLE',
      targetId: updated.id,
      status: 'SUCCESS',
      metadata: {
        code: updated.code,
        isActive: updated.isActive,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return mapRoleToDto(updated);
  }

  async deleteRole(id: string, actor: AuthenticatedUser, meta: RequestMetadata): Promise<void> {
    const existing = await this.prisma.role.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Role not found');
    }

    if (existing.isSystem) {
      throw new ForbiddenException('System-critical roles cannot be deleted');
    }

    this.tenantAuth.assertCanManageTargetHierarchy(actor, existing.hierarchyLevel);

    const assignedUsersCount = await this.prisma.userRole.count({
      where: { roleId: id },
    });

    if (assignedUsersCount > 0) {
      throw new ConflictException('Cannot delete role because it is still assigned to users');
    }

    await this.prisma.role.delete({
      where: { id },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'ROLE.DELETED',
      targetType: 'ROLE',
      targetId: id,
      status: 'SUCCESS',
      metadata: { code: existing.code },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });
  }

  async updateRolePermissions(
    id: string,
    dto: AssignRolePermissionsDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<RoleResponseDto> {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: roleWithPermissionsInclude,
    });

    if (!role) {
      throw new NotFoundException('Role not found');
    }

    this.tenantAuth.assertCanManageTargetHierarchy(actor, role.hierarchyLevel);

    if (role.code === SYSTEM_ROLE_CODES.SUPER_ADMIN && !actor.isSuperAdmin) {
      throw new ForbiddenException('Only a super admin can modify SUPER_ADMIN permissions');
    }

    const mode = dto.mode ?? PermissionAssignmentMode.REPLACE;
    const uniquePermissionIds = Array.from(new Set(dto.permissionIds));

    if (mode !== PermissionAssignmentMode.REMOVE && uniquePermissionIds.length > 0) {
      await this.validatePermissionsForActor(uniquePermissionIds, actor);
    }

    if (role.code === SYSTEM_ROLE_CODES.SUPER_ADMIN && mode === PermissionAssignmentMode.REMOVE) {
      throw new ForbiddenException('Cannot strip permissions from SUPER_ADMIN role');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (mode === PermissionAssignmentMode.REPLACE) {
        await tx.rolePermission.deleteMany({ where: { roleId: id } });
        if (uniquePermissionIds.length > 0) {
          await tx.rolePermission.createMany({
            data: uniquePermissionIds.map((permissionId) => ({
              roleId: id,
              permissionId,
            })),
            skipDuplicates: true,
          });
        }
      } else if (mode === PermissionAssignmentMode.ADD) {
        if (uniquePermissionIds.length > 0) {
          await tx.rolePermission.createMany({
            data: uniquePermissionIds.map((permissionId) => ({
              roleId: id,
              permissionId,
            })),
            skipDuplicates: true,
          });
        }
      } else if (mode === PermissionAssignmentMode.REMOVE && uniquePermissionIds.length > 0) {
        await tx.rolePermission.deleteMany({
          where: {
            roleId: id,
            permissionId: { in: uniquePermissionIds },
          },
        });
      }

      return tx.role.findUniqueOrThrow({
        where: { id },
        include: roleWithPermissionsInclude,
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'ROLE.PERMISSIONS_UPDATED',
      targetType: 'ROLE',
      targetId: updated.id,
      status: 'SUCCESS',
      metadata: {
        roleCode: updated.code,
        mode,
        permissionIdsCount: uniquePermissionIds.length,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return mapRoleToDto(updated);
  }

  private async validatePermissionsForActor(
    permissionIds: string[],
    actor: AuthenticatedUser,
  ): Promise<void> {
    const permissions = await this.prisma.permission.findMany({
      where: { id: { in: permissionIds } },
      select: { id: true, code: true },
    });

    if (permissions.length !== permissionIds.length) {
      throw new BadRequestException('One or more permission IDs do not exist');
    }

    if (!actor.isSuperAdmin) {
      const actorPermissions = new Set(actor.permissions);
      const unauthorized = permissions.filter((p) => !actorPermissions.has(p.code));
      if (unauthorized.length > 0) {
        throw new ForbiddenException('Cannot grant permissions that you do not hold yourself');
      }
    }
  }
}
