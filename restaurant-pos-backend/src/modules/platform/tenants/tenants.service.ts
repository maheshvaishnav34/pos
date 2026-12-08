import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { BusinessStatus, Prisma } from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { ConsolidatedCacheService } from '../../consolidated/cache/consolidated-cache.service.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type {
  CreatePlatformBusinessDto,
  ListPlatformAuditLogsQueryDto,
  ListPlatformBusinessesQueryDto,
  PlatformBusinessActionDto,
  UpdatePlatformBusinessDto,
} from '../dto/tenant.dto.js';

function assertSuperAdmin(actor: AuthenticatedUser): void {
  if (!actor.isSuperAdmin) {
    throw new ForbiddenException('Platform Super Admin access required');
  }
}

@Injectable()
export class TenantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    @Optional() private readonly consolidatedCache?: ConsolidatedCacheService,
  ) {}

  async listBusinesses(query: ListPlatformBusinessesQueryDto, actor: AuthenticatedUser) {
    assertSuperAdmin(actor);

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.BusinessWhereInput = {
      ...(query.status !== undefined && { status: query.status }),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { code: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.business.findMany({
        where,
        include: {
          _count: { select: { outlets: true, businessUsers: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.business.count({ where }),
    ]);

    return { items, total, page, limit };
  }

  async createBusiness(
    dto: CreatePlatformBusinessDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    assertSuperAdmin(actor);

    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.business.findUnique({
      where: { code },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Business with code '${code}' already exists`);
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const biz = await tx.business.create({
        data: {
          name: dto.name.trim(),
          legalName: dto.legalName?.trim() ?? null,
          code,
          businessType: dto.businessType?.trim() ?? null,
          email: dto.email?.trim().toLowerCase() ?? null,
          phone: dto.phone?.trim() ?? null,
          status: BusinessStatus.ACTIVE,
          isActive: true,
        },
      });

      const txPart: Partial<typeof tx> = tx;
      if (typeof txPart.businessSettings?.create === 'function') {
        await txPart.businessSettings.create({
          data: {
            businessId: biz.id,
            defaultCurrency: dto.defaultCurrency ?? 'INR',
            timezone: dto.timezone ?? 'Asia/Kolkata',
          },
        });
      }

      return biz;
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: created.id,
      action: 'platform.business.created',
      targetType: 'BUSINESS',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: { code: created.code },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return created;
  }

  async updateBusiness(
    id: string,
    dto: UpdatePlatformBusinessDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    assertSuperAdmin(actor);

    const existing = await this.prisma.business.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Business ${id} not found`);
    }

    const updated = await this.prisma.business.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name.trim() }),
        ...(dto.legalName !== undefined && { legalName: dto.legalName }),
        ...(dto.businessType !== undefined && { businessType: dto.businessType }),
        ...(dto.email !== undefined && { email: dto.email ? dto.email.toLowerCase() : null }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: id,
      action: 'platform.business.updated',
      targetType: 'BUSINESS',
      targetId: id,
      status: 'SUCCESS',
      metadata: { fields: Object.keys(dto) },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return updated;
  }

  async suspendBusiness(
    id: string,
    dto: PlatformBusinessActionDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    assertSuperAdmin(actor);

    const existing = await this.prisma.business.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Business ${id} not found`);
    }

    const updated = await this.prisma.business.update({
      where: { id },
      data: {
        status: BusinessStatus.SUSPENDED,
        isActive: false,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: id,
      action: 'platform.business.suspended',
      targetType: 'BUSINESS',
      targetId: id,
      status: 'SUCCESS',
      metadata: { reason: dto.reason ?? null },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return updated;
  }

  async reactivateBusiness(
    id: string,
    dto: PlatformBusinessActionDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    assertSuperAdmin(actor);

    const existing = await this.prisma.business.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Business ${id} not found`);
    }

    const updated = await this.prisma.business.update({
      where: { id },
      data: {
        status: BusinessStatus.ACTIVE,
        isActive: true,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: id,
      action: 'platform.business.reactivated',
      targetType: 'BUSINESS',
      targetId: id,
      status: 'SUCCESS',
      metadata: { reason: dto.reason ?? null },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return updated;
  }

  async getSystemHealth(actor: AuthenticatedUser) {
    assertSuperAdmin(actor);

    const prismaPart: Partial<typeof this.prisma> = this.prisma;
    const dbCheck =
      typeof prismaPart.checkHealth === 'function'
        ? await prismaPart.checkHealth()
        : { status: 'unknown' };

    const redisCheck = this.consolidatedCache
      ? await this.consolidatedCache.pingRedis()
      : { status: 'fallback', host: 'localhost', port: 6379 };

    const [pendingExports, pendingWebhooks, unreadNotifications] = await Promise.all([
      typeof prismaPart.reportExport?.count === 'function'
        ? prismaPart.reportExport.count({ where: { status: 'PENDING' } })
        : 0,
      typeof prismaPart.webhookLog?.count === 'function'
        ? prismaPart.webhookLog.count({ where: { status: { in: ['RECEIVED', 'RETRYING'] } } })
        : 0,
      typeof prismaPart.notification?.count === 'function'
        ? prismaPart.notification.count({ where: { isRead: false } })
        : 0,
    ]);

    return {
      status: dbCheck.status === 'up' || dbCheck.status === 'unknown' ? 'ok' : 'degraded',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      checks: {
        database: dbCheck,
        redis: redisCheck,
      },
      queues: {
        pendingReportExports: pendingExports,
        pendingWebhookDeliveries: pendingWebhooks,
        unreadNotifications,
      },
    };
  }

  async listAuditLogs(query: ListPlatformAuditLogsQueryDto, actor: AuthenticatedUser) {
    assertSuperAdmin(actor);

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.AuditLogWhereInput = {
      ...(query.businessId !== undefined && { businessId: query.businessId }),
      ...(query.outletId !== undefined && { outletId: query.outletId }),
      ...(query.actorUserId !== undefined && { actorUserId: query.actorUserId }),
      ...(query.action !== undefined && { action: query.action }),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(`${query.from.slice(0, 10)}T00:00:00.000Z`) } : {}),
              ...(query.to ? { lte: new Date(`${query.to.slice(0, 10)}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return { items, total, page, limit };
  }
}
