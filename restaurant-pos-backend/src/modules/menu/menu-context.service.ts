import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { TenantAuthorizationService } from '../authorization/tenant-authorization.service.js';
import type { RequestMetadata } from '../permissions/permissions.service.js';

@Injectable()
export class MenuContextService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  async resolveBusinessIdForActor(
    actor: AuthenticatedUser,
    requestedBusinessId: string | undefined,
    requireBusinessWide: boolean,
    meta: RequestMetadata = {},
  ): Promise<string> {
    let businessId = requestedBusinessId;

    if (!businessId) {
      const activeBusinesses = actor.businesses.filter((b) => b.isActive);
      if (activeBusinesses.length === 1 && !actor.isSuperAdmin) {
        businessId = activeBusinesses[0].businessId;
      } else if (activeBusinesses.length === 0 && !actor.isSuperAdmin) {
        throw new ForbiddenException('You do not belong to any active business');
      } else {
        throw new BadRequestException(
          'businessId is required when accessing menu resources across multiple businesses',
        );
      }
    }

    await this.assertBusinessAccess(actor, businessId, requireBusinessWide, meta);

    const exists = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { id: true },
    });
    if (!exists) {
      throw new NotFoundException('Business not found');
    }

    return businessId;
  }

  async assertBusinessAccess(
    actor: AuthenticatedUser,
    businessId: string,
    requireBusinessWide: boolean,
    meta: RequestMetadata = {},
  ): Promise<void> {
    try {
      if (requireBusinessWide) {
        this.tenantAuth.assertHasBusinessWideAccess(actor, businessId);
      } else {
        this.tenantAuth.assertCanAccessBusiness(actor, businessId);
      }
    } catch (error) {
      if (error instanceof ForbiddenException) {
        await this.auditService.log({
          actorUserId: actor.id,
          businessId,
          action: 'AUTHZ.TENANT_ACCESS_DENIED',
          targetType: 'BUSINESS',
          targetId: businessId,
          status: 'DENIED',
          metadata: { source: 'menu', requireBusinessWide },
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ?? null,
          requestId: meta.requestId ?? null,
        });
      }
      throw error;
    }
  }

  async resolveOutletWithAccess(
    actor: AuthenticatedUser,
    outletId: string,
    expectedBusinessId?: string,
    meta: RequestMetadata = {},
  ): Promise<{ id: string; businessId: string; timezone: string }> {
    try {
      await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    } catch (error) {
      if (error instanceof ForbiddenException) {
        await this.auditService.log({
          actorUserId: actor.id,
          outletId,
          action: 'AUTHZ.TENANT_ACCESS_DENIED',
          targetType: 'OUTLET',
          targetId: outletId,
          status: 'DENIED',
          metadata: { source: 'menu' },
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ?? null,
          requestId: meta.requestId ?? null,
        });
      }
      throw error;
    }

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: {
        id: true,
        businessId: true,
        timezone: true,
        settings: { select: { timezone: true } },
        business: {
          select: {
            settings: { select: { timezone: true } },
          },
        },
      },
    });

    if (!outlet) {
      throw new NotFoundException('Outlet not found');
    }

    if (expectedBusinessId && outlet.businessId !== expectedBusinessId) {
      throw new BadRequestException('Requested outlet does not belong to the specified business');
    }

    return {
      id: outlet.id,
      businessId: outlet.businessId,
      timezone:
        outlet.settings?.timezone ?? outlet.timezone ?? outlet.business.settings?.timezone ?? 'UTC',
    };
  }

  async logAudit(input: {
    actorUserId: string;
    businessId?: string | null;
    outletId?: string | null;
    action: string;
    targetType: string;
    targetId?: string | null;
    metadata?: Record<string, unknown>;
    meta?: RequestMetadata;
  }): Promise<void> {
    await this.auditService.log({
      actorUserId: input.actorUserId,
      businessId: input.businessId ?? null,
      outletId: input.outletId ?? null,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      status: 'SUCCESS',
      metadata: input.metadata,
      ipAddress: input.meta?.ipAddress ?? null,
      userAgent: input.meta?.userAgent ?? null,
      requestId: input.meta?.requestId ?? null,
    });
  }
}
