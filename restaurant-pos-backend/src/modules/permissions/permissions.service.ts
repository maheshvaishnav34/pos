import { ConflictException, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import type { CreatePermissionDto } from './dto/create-permission.dto.js';
import type { ListPermissionsQueryDto } from './dto/list-permissions-query.dto.js';
import type { PermissionResponseDto } from './dto/permission-response.dto.js';

export interface RequestMetadata {
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

@Injectable()
export class PermissionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listPermissions(query: ListPermissionsQueryDto): Promise<PermissionResponseDto[]> {
    const where: Prisma.PermissionWhereInput = {};

    if (query.module?.trim()) {
      where.module = query.module.trim().toLowerCase();
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { code: { contains: term, mode: 'insensitive' } },
        { name: { contains: term, mode: 'insensitive' } },
      ];
    }

    return this.prisma.permission.findMany({
      where,
      orderBy: [{ module: 'asc' }, { code: 'asc' }],
    });
  }

  async createPermission(
    dto: CreatePermissionDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<PermissionResponseDto> {
    const code = dto.code.trim().toLowerCase();
    const moduleName = dto.module.trim().toLowerCase();

    const existing = await this.prisma.permission.findUnique({
      where: { code },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException(`Permission with code '${code}' already exists`);
    }

    const permission = await this.prisma.permission.create({
      data: {
        code,
        name: dto.name.trim(),
        module: moduleName,
        description: dto.description?.trim() ?? null,
        isSystem: false,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'PERMISSION.CREATED',
      targetType: 'PERMISSION',
      targetId: permission.id,
      status: 'SUCCESS',
      metadata: { code: permission.code, module: permission.module },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return permission;
  }
}
