import { createHash } from 'node:crypto';
import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { RequestMetadata } from '../../../modules/permissions/permissions.service.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type {
  AuthorizedOutletSummary,
  DashboardScopeType,
  ResolvedDashboardScope,
} from '../interfaces/dashboard-query.interface.js';

@Injectable()
export class DashboardScopeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  async resolveScope(
    actor: AuthenticatedUser,
    filters: { businessId?: string; outletId?: string; timezone?: string },
    meta: RequestMetadata,
  ): Promise<ResolvedDashboardScope> {
    if (filters.outletId) {
      return this.resolveSingleOutletScope(
        actor,
        filters.outletId,
        filters.businessId,
        filters.timezone,
        meta,
      );
    }

    if (filters.businessId) {
      return this.resolveSingleBusinessScope(actor, filters.businessId, filters.timezone, meta);
    }

    return this.resolveDefaultActorScope(actor, filters.timezone);
  }

  private async resolveSingleOutletScope(
    actor: AuthenticatedUser,
    outletId: string,
    requestedBusinessId: string | undefined,
    requestedTimezone: string | undefined,
    meta: RequestMetadata,
  ): Promise<ResolvedDashboardScope> {
    try {
      await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    } catch (error) {
      if (error instanceof ForbiddenException) {
        await this.auditDeniedTenantAccess(actor.id, 'OUTLET', outletId, null, outletId, meta);
      }
      throw error;
    }

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: {
        id: true,
        businessId: true,
        name: true,
        code: true,
        status: true,
        isActive: true,
        city: true,
        timezone: true,
        settings: { select: { timezone: true } },
        business: {
          select: {
            id: true,
            settings: { select: { defaultCurrency: true, timezone: true } },
          },
        },
      },
    });

    if (!outlet) {
      throw new BadRequestException('Requested outlet does not exist');
    }

    if (requestedBusinessId && outlet.businessId !== requestedBusinessId) {
      throw new BadRequestException('Requested outlet does not belong to the specified business');
    }

    const resolvedTimezone =
      requestedTimezone?.trim() ??
      outlet.settings?.timezone ??
      outlet.timezone ??
      outlet.business.settings?.timezone ??
      'UTC';
    const currency = outlet.business.settings?.defaultCurrency ?? 'INR';

    const outletSummary: AuthorizedOutletSummary = {
      id: outlet.id,
      businessId: outlet.businessId,
      outletName: outlet.name,
      outletCode: outlet.code,
      status: outlet.status,
      isActive: outlet.isActive,
      city: outlet.city ?? null,
      timezone: outlet.settings?.timezone ?? outlet.timezone ?? resolvedTimezone,
    };

    return this.finalizeScope({
      actor,
      scopeType: 'OUTLET',
      businessIds: [outlet.businessId],
      authorizedOutlets: [outletSummary],
      currency,
      timezone: resolvedTimezone,
    });
  }

  private async resolveSingleBusinessScope(
    actor: AuthenticatedUser,
    businessId: string,
    requestedTimezone: string | undefined,
    meta: RequestMetadata,
  ): Promise<ResolvedDashboardScope> {
    try {
      this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    } catch (error) {
      if (error instanceof ForbiddenException) {
        await this.auditDeniedTenantAccess(
          actor.id,
          'BUSINESS',
          businessId,
          businessId,
          null,
          meta,
        );
      }
      throw error;
    }

    const hasBusinessWide = this.tenantAuth.hasBusinessWideAccess(actor, businessId);
    const assignedOutletIds = actor.outlets
      .filter((o) => o.isActive && o.businessId === businessId)
      .map((o) => o.outletId);

    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: {
        id: true,
        settings: { select: { defaultCurrency: true, timezone: true } },
        outlets: {
          where: hasBusinessWide ? {} : { id: { in: assignedOutletIds } },
          select: {
            id: true,
            businessId: true,
            name: true,
            code: true,
            status: true,
            isActive: true,
            city: true,
            timezone: true,
            settings: { select: { timezone: true } },
          },
          orderBy: { name: 'asc' },
        },
      },
    });

    if (!business) {
      throw new BadRequestException('Requested business does not exist');
    }

    const businessTz = business.settings?.timezone ?? 'UTC';
    const currency = business.settings?.defaultCurrency ?? 'INR';
    const resolvedTimezone = requestedTimezone?.trim() ?? businessTz;

    const authorizedOutlets: AuthorizedOutletSummary[] = business.outlets.map((o) => ({
      id: o.id,
      businessId: o.businessId,
      outletName: o.name,
      outletCode: o.code,
      status: o.status,
      isActive: o.isActive,
      city: o.city ?? null,
      timezone: o.settings?.timezone ?? o.timezone ?? businessTz,
    }));

    return this.finalizeScope({
      actor,
      scopeType: hasBusinessWide ? 'BUSINESS' : 'OUTLET',
      businessIds: [business.id],
      authorizedOutlets,
      currency,
      timezone: resolvedTimezone,
    });
  }

  private async resolveDefaultActorScope(
    actor: AuthenticatedUser,
    requestedTimezone: string | undefined,
  ): Promise<ResolvedDashboardScope> {
    if (actor.isSuperAdmin) {
      const [businesses, outlets] = await Promise.all([
        this.prisma.business.findMany({
          select: {
            id: true,
            settings: { select: { defaultCurrency: true, timezone: true } },
          },
          orderBy: { createdAt: 'asc' },
          take: 200,
        }),
        this.prisma.outlet.findMany({
          select: {
            id: true,
            businessId: true,
            name: true,
            code: true,
            status: true,
            isActive: true,
            city: true,
            timezone: true,
            settings: { select: { timezone: true } },
          },
          orderBy: { name: 'asc' },
          take: 500,
        }),
      ]);

      const defaultBusinessSettings = businesses.length === 1 ? businesses[0].settings : null;
      const resolvedTimezone =
        requestedTimezone?.trim() ?? defaultBusinessSettings?.timezone ?? 'UTC';
      const currency = defaultBusinessSettings?.defaultCurrency ?? 'INR';

      const authorizedOutlets: AuthorizedOutletSummary[] = outlets.map((o) => ({
        id: o.id,
        businessId: o.businessId,
        outletName: o.name,
        outletCode: o.code,
        status: o.status,
        isActive: o.isActive,
        city: o.city ?? null,
        timezone: o.settings?.timezone ?? o.timezone ?? resolvedTimezone,
      }));

      return this.finalizeScope({
        actor,
        scopeType: 'PLATFORM',
        businessIds: businesses.map((b) => b.id),
        authorizedOutlets,
        currency,
        timezone: resolvedTimezone,
      });
    }

    const activeBusinessIds = actor.businesses.filter((b) => b.isActive).map((b) => b.businessId);
    if (activeBusinessIds.length === 0) {
      return this.finalizeScope({
        actor,
        scopeType: 'OUTLET',
        businessIds: [],
        authorizedOutlets: [],
        currency: 'INR',
        timezone: requestedTimezone?.trim() ?? 'UTC',
      });
    }

    const businessWideIds = activeBusinessIds.filter((bid) =>
      this.tenantAuth.hasBusinessWideAccess(actor, bid),
    );
    const assignedOutletIds = actor.outlets.filter((o) => o.isActive).map((o) => o.outletId);

    const outletFilterClauses = [
      ...(businessWideIds.length > 0 ? [{ businessId: { in: businessWideIds } }] : []),
      ...(assignedOutletIds.length > 0 ? [{ id: { in: assignedOutletIds } }] : []),
    ];

    const [businesses, outlets] = await Promise.all([
      this.prisma.business.findMany({
        where: { id: { in: activeBusinessIds } },
        select: {
          id: true,
          settings: { select: { defaultCurrency: true, timezone: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      outletFilterClauses.length > 0
        ? this.prisma.outlet.findMany({
            where: { OR: outletFilterClauses },
            select: {
              id: true,
              businessId: true,
              name: true,
              code: true,
              status: true,
              isActive: true,
              city: true,
              timezone: true,
              settings: { select: { timezone: true } },
            },
            orderBy: { name: 'asc' },
          })
        : Promise.resolve([]),
    ]);

    const businessSettingsById = new Map(businesses.map((b) => [b.id, b.settings]));
    const firstBusinessSettings = businesses[0]?.settings ?? null;
    const firstOutletTz = outlets[0]?.settings?.timezone ?? outlets[0]?.timezone ?? null;
    const resolvedTimezone =
      requestedTimezone?.trim() ??
      (businessWideIds.length > 0
        ? (firstBusinessSettings?.timezone ?? firstOutletTz ?? 'UTC')
        : (firstOutletTz ?? firstBusinessSettings?.timezone ?? 'UTC'));

    const currency = firstBusinessSettings?.defaultCurrency ?? 'INR';

    const authorizedOutlets: AuthorizedOutletSummary[] = outlets.map((o) => ({
      id: o.id,
      businessId: o.businessId,
      outletName: o.name,
      outletCode: o.code,
      status: o.status,
      isActive: o.isActive,
      city: o.city ?? null,
      timezone:
        o.settings?.timezone ??
        o.timezone ??
        businessSettingsById.get(o.businessId)?.timezone ??
        resolvedTimezone,
    }));

    return this.finalizeScope({
      actor,
      scopeType: businessWideIds.length > 0 ? 'BUSINESS' : 'OUTLET',
      businessIds: activeBusinessIds,
      authorizedOutlets,
      currency,
      timezone: resolvedTimezone,
    });
  }

  private finalizeScope(input: {
    actor: AuthenticatedUser;
    scopeType: DashboardScopeType;
    businessIds: string[];
    authorizedOutlets: AuthorizedOutletSummary[];
    currency: string;
    timezone: string;
  }): ResolvedDashboardScope {
    const sortedBusinessIds = Array.from(new Set(input.businessIds)).sort();
    const sortedOutletIds = Array.from(new Set(input.authorizedOutlets.map((o) => o.id))).sort();

    const sigInput = JSON.stringify({
      scopeType: input.scopeType,
      isSuperAdmin: input.actor.isSuperAdmin,
      businessIds: sortedBusinessIds,
      outletIds: sortedOutletIds,
      perms: input.actor.permissions,
    });
    const authorizationSignature = createHash('sha256').update(sigInput).digest('hex').slice(0, 16);

    return {
      actorUserId: input.actor.id,
      isSuperAdmin: input.actor.isSuperAdmin,
      scopeType: input.scopeType,
      businessIds: sortedBusinessIds,
      outletIds: sortedOutletIds,
      authorizedOutlets: input.authorizedOutlets,
      currency: input.currency,
      timezone: input.timezone,
      authorizationSignature,
    };
  }

  private async auditDeniedTenantAccess(
    actorUserId: string,
    targetType: 'BUSINESS' | 'OUTLET',
    targetId: string,
    businessId: string | null,
    outletId: string | null,
    meta: RequestMetadata,
  ): Promise<void> {
    await this.auditService.log({
      actorUserId,
      businessId,
      outletId,
      action: 'AUTHZ.TENANT_ACCESS_DENIED',
      targetType,
      targetId,
      status: 'DENIED',
      metadata: { source: 'dashboard' },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });
  }
}
