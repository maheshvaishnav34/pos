import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  type BusinessSubscription,
  Prisma,
  type SubscriptionPlan,
  SubscriptionStatus,
} from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type {
  CreateBusinessSubscriptionDto,
  CreateSubscriptionPlanDto,
  ListBusinessSubscriptionsQueryDto,
  ListSubscriptionPlansQueryDto,
  UpdateBusinessSubscriptionDto,
  UpdateSubscriptionPlanDto,
} from '../dto/subscription.dto.js';
import type {
  BusinessSubscriptionView,
  SubscriptionPlanView,
} from '../interfaces/platform.interface.js';

function assertSuperAdmin(actor: AuthenticatedUser): void {
  if (!actor.isSuperAdmin) {
    throw new ForbiddenException('Platform Super Admin access required');
  }
}

export function toPlanView(row: SubscriptionPlan): SubscriptionPlanView {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    description: row.description,
    maxOutlets: row.maxOutlets,
    maxUsers: row.maxUsers,
    features: row.features,
    monthlyPrice: formatDecimalMoney(row.monthlyPrice),
    annualPrice: formatDecimalMoney(row.annualPrice),
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toSubscriptionView(
  row: BusinessSubscription & {
    plan?: SubscriptionPlan | null;
    business?: { id: string; name: string; code: string } | null;
  },
): BusinessSubscriptionView {
  return {
    id: row.id,
    businessId: row.businessId,
    planId: row.planId,
    status: row.status,
    trialEndsAt: row.trialEndsAt,
    currentPeriodStart: row.currentPeriodStart,
    currentPeriodEnd: row.currentPeriodEnd,
    cancelledAt: row.cancelledAt,
    cancelReason: row.cancelReason,
    ...(row.plan ? { plan: toPlanView(row.plan) } : {}),
    ...(row.business ? { business: row.business } : {}),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listPlans(
    query: ListSubscriptionPlansQueryDto,
    actor: AuthenticatedUser,
  ): Promise<SubscriptionPlanView[]> {
    assertSuperAdmin(actor);
    const rows = await this.prisma.subscriptionPlan.findMany({
      where: {
        ...(query.isActive !== undefined && { isActive: query.isActive }),
      },
      orderBy: [{ monthlyPrice: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(toPlanView);
  }

  async createPlan(
    dto: CreateSubscriptionPlanDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<SubscriptionPlanView> {
    assertSuperAdmin(actor);

    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.subscriptionPlan.findUnique({
      where: { code },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`SubscriptionPlan with code '${code}' already exists`);
    }

    const created = await this.prisma.subscriptionPlan.create({
      data: {
        name: dto.name.trim(),
        code,
        description: dto.description ?? null,
        maxOutlets: dto.maxOutlets,
        maxUsers: dto.maxUsers,
        features: dto.features as Prisma.InputJsonValue,
        monthlyPrice: new Prisma.Decimal(dto.monthlyPrice),
        annualPrice: new Prisma.Decimal(dto.annualPrice),
        isActive: dto.isActive ?? true,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'platform.plan.created',
      targetType: 'SUBSCRIPTION_PLAN',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: { code: created.code, maxOutlets: created.maxOutlets, maxUsers: created.maxUsers },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toPlanView(created);
  }

  async updatePlan(
    id: string,
    dto: UpdateSubscriptionPlanDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<SubscriptionPlanView> {
    assertSuperAdmin(actor);

    const existing = await this.prisma.subscriptionPlan.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`SubscriptionPlan ${id} not found`);
    }

    const updated = await this.prisma.subscriptionPlan.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name.trim() }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.maxOutlets !== undefined && { maxOutlets: dto.maxOutlets }),
        ...(dto.maxUsers !== undefined && { maxUsers: dto.maxUsers }),
        ...(dto.features !== undefined && {
          features: dto.features as Prisma.InputJsonValue,
        }),
        ...(dto.monthlyPrice !== undefined && {
          monthlyPrice: new Prisma.Decimal(dto.monthlyPrice),
        }),
        ...(dto.annualPrice !== undefined && {
          annualPrice: new Prisma.Decimal(dto.annualPrice),
        }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'platform.plan.updated',
      targetType: 'SUBSCRIPTION_PLAN',
      targetId: id,
      status: 'SUCCESS',
      metadata: { maxOutlets: updated.maxOutlets, maxUsers: updated.maxUsers },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toPlanView(updated);
  }

  async listSubscriptions(query: ListBusinessSubscriptionsQueryDto, actor: AuthenticatedUser) {
    assertSuperAdmin(actor);

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.BusinessSubscriptionWhereInput = {
      ...(query.status !== undefined && { status: query.status }),
      ...(query.businessId !== undefined && { businessId: query.businessId }),
    };

    const [rows, total] = await Promise.all([
      this.prisma.businessSubscription.findMany({
        where,
        include: {
          plan: true,
          business: { select: { id: true, name: true, code: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.businessSubscription.count({ where }),
    ]);

    return {
      items: rows.map(toSubscriptionView),
      total,
      page,
      limit,
    };
  }

  async assignSubscription(
    dto: CreateBusinessSubscriptionDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<BusinessSubscriptionView> {
    assertSuperAdmin(actor);

    const business = await this.prisma.business.findUnique({
      where: { id: dto.businessId },
      select: { id: true },
    });
    if (!business) {
      throw new NotFoundException(`Business ${dto.businessId} not found`);
    }

    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { id: dto.planId },
      select: { id: true, code: true },
    });
    if (!plan) {
      throw new NotFoundException(`SubscriptionPlan ${dto.planId} not found`);
    }

    const existing = await this.prisma.businessSubscription.findUnique({
      where: { businessId: dto.businessId },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        `Business ${dto.businessId} already has a subscription (${existing.id})`,
      );
    }

    const now = new Date();
    const periodStart = dto.currentPeriodStart ? new Date(dto.currentPeriodStart) : now;
    const periodEnd = dto.currentPeriodEnd
      ? new Date(dto.currentPeriodEnd)
      : new Date(periodStart.getTime() + 30 * 86_400_000);

    const created = await this.prisma.businessSubscription.create({
      data: {
        businessId: dto.businessId,
        planId: dto.planId,
        status: dto.status ?? SubscriptionStatus.ACTIVE,
        trialEndsAt: dto.trialEndsAt ? new Date(dto.trialEndsAt) : null,
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
      },
      include: {
        plan: true,
        business: { select: { id: true, name: true, code: true } },
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: dto.businessId,
      action: 'platform.subscription.assigned',
      targetType: 'BUSINESS_SUBSCRIPTION',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: { planCode: plan.code, status: created.status },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toSubscriptionView(created);
  }

  async updateSubscription(
    id: string,
    dto: UpdateBusinessSubscriptionDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<BusinessSubscriptionView> {
    assertSuperAdmin(actor);

    const existing = await this.prisma.businessSubscription.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`BusinessSubscription ${id} not found`);
    }

    if (dto.planId) {
      const plan = await this.prisma.subscriptionPlan.findUnique({
        where: { id: dto.planId },
        select: { id: true },
      });
      if (!plan) {
        throw new NotFoundException(`SubscriptionPlan ${dto.planId} not found`);
      }
    }

    const updated = await this.prisma.businessSubscription.update({
      where: { id },
      data: {
        ...(dto.planId !== undefined && { planId: dto.planId }),
        ...(dto.status !== undefined && {
          status: dto.status,
          ...(dto.status === SubscriptionStatus.CANCELLED ? { cancelledAt: new Date() } : {}),
        }),
        ...(dto.trialEndsAt !== undefined && {
          trialEndsAt: dto.trialEndsAt ? new Date(dto.trialEndsAt) : null,
        }),
        ...(dto.currentPeriodStart !== undefined && {
          currentPeriodStart: new Date(dto.currentPeriodStart),
        }),
        ...(dto.currentPeriodEnd !== undefined && {
          currentPeriodEnd: new Date(dto.currentPeriodEnd),
        }),
        ...(dto.cancelReason !== undefined && { cancelReason: dto.cancelReason }),
      },
      include: {
        plan: true,
        business: { select: { id: true, name: true, code: true } },
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.businessId,
      action: 'platform.subscription.updated',
      targetType: 'BUSINESS_SUBSCRIPTION',
      targetId: id,
      status: 'SUCCESS',
      metadata: { status: updated.status, planId: updated.planId },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toSubscriptionView(updated);
  }
}
