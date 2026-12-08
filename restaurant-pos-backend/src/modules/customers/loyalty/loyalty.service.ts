import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  CustomerStatus,
  LoyaltyTxType,
  OrderStatus,
  Prisma,
} from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type {
  CreateLoyaltyTierDto,
  ListLoyaltyLedgerQueryDto,
  RecordLoyaltyTxDto,
  RedeemLoyaltyDto,
  UpdateLoyaltyTierDto,
} from '../dto/loyalty.dto.js';
import { TierEvaluationService } from './tier-evaluation.service.js';

const ZERO = new Prisma.Decimal('0.00');
const DEFAULT_LOYALTY_EARN_RATE = new Prisma.Decimal('0.10');

function resolveEarnRateFromPreferences(
  preferences: Prisma.JsonValue | null | undefined,
): Prisma.Decimal {
  if (!preferences || typeof preferences !== 'object' || Array.isArray(preferences)) {
    return DEFAULT_LOYALTY_EARN_RATE;
  }
  const raw = (preferences as Record<string, unknown>).loyaltyEarnRate;
  if (typeof raw === 'string' || typeof raw === 'number') {
    const parsed = new Prisma.Decimal(raw);
    if (parsed.gte(ZERO)) {
      return parsed;
    }
  }
  return DEFAULT_LOYALTY_EARN_RATE;
}

@Injectable()
export class LoyaltyService {
  private readonly logger = new Logger(LoyaltyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly tierEvaluation: TierEvaluationService,
    private readonly auditService: AuditService,
  ) {}

  async listTiers(businessId: string, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    const tiers = await this.prisma.loyaltyTier.findMany({
      where: { businessId },
      orderBy: { minimumPoints: 'asc' },
    });
    return tiers.map((t) => ({
      ...t,
      minimumPoints: formatDecimalMoney(t.minimumPoints),
      multiplier: formatDecimalMoney(t.multiplier),
    }));
  }

  async createTier(
    businessId: string,
    dto: CreateLoyaltyTierDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const existing = await this.prisma.loyaltyTier.findFirst({
      where: { businessId, name: dto.name },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Loyalty tier '${dto.name}' already exists in business`);
    }

    const created = await this.prisma.loyaltyTier.create({
      data: {
        businessId,
        name: dto.name,
        minimumPoints: new Prisma.Decimal(dto.minimumPoints).toDecimalPlaces(2),
        multiplier: dto.multiplier
          ? new Prisma.Decimal(dto.multiplier).toDecimalPlaces(2)
          : new Prisma.Decimal('1.00'),
        ...(dto.benefits !== undefined ? { benefits: dto.benefits as Prisma.InputJsonValue } : {}),
        isDefault: dto.isDefault ?? false,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId,
      outletId: null,
      action: 'loyalty.tier_created',
      targetType: 'LOYALTY_TIER',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: { name: created.name, minimumPoints: formatDecimalMoney(created.minimumPoints) },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return {
      ...created,
      minimumPoints: formatDecimalMoney(created.minimumPoints),
      multiplier: formatDecimalMoney(created.multiplier),
    };
  }

  async updateTier(
    businessId: string,
    tierId: string,
    dto: UpdateLoyaltyTierDto,
    actor: AuthenticatedUser,
  ) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const existing = await this.prisma.loyaltyTier.findFirst({
      where: { id: tierId, businessId },
    });
    if (!existing) {
      throw new NotFoundException(`LoyaltyTier ${tierId} not found in business`);
    }

    if (dto.name && dto.name !== existing.name) {
      const dup = await this.prisma.loyaltyTier.findFirst({
        where: { businessId, name: dto.name, id: { not: tierId } },
        select: { id: true },
      });
      if (dup) {
        throw new ConflictException(`Loyalty tier '${dto.name}' already exists in business`);
      }
    }

    const updated = await this.prisma.loyaltyTier.update({
      where: { id: tierId },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.minimumPoints !== undefined && {
          minimumPoints: new Prisma.Decimal(dto.minimumPoints).toDecimalPlaces(2),
        }),
        ...(dto.multiplier !== undefined && {
          multiplier: new Prisma.Decimal(dto.multiplier).toDecimalPlaces(2),
        }),
        ...(dto.benefits !== undefined && { benefits: dto.benefits as Prisma.InputJsonValue }),
        ...(dto.isDefault !== undefined && { isDefault: dto.isDefault }),
      },
    });

    return {
      ...updated,
      minimumPoints: formatDecimalMoney(updated.minimumPoints),
      multiplier: formatDecimalMoney(updated.multiplier),
    };
  }

  async getCustomerLoyalty(
    customerId: string,
    query: ListLoyaltyLedgerQueryDto,
    actor: AuthenticatedUser,
  ) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: {
        id: true,
        businessId: true,
        name: true,
        loyaltyPoints: true,
        loyaltyTier: true,
      },
    });
    if (!customer) {
      throw new NotFoundException(`Customer ${customerId} not found`);
    }

    this.tenantAuth.assertCanAccessBusiness(actor, customer.businessId);

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.loyaltyTransaction.findMany({
        where: { customerId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.loyaltyTransaction.count({ where: { customerId } }),
    ]);

    return {
      customerId: customer.id,
      name: customer.name,
      loyaltyPoints: formatDecimalMoney(customer.loyaltyPoints),
      loyaltyTier: customer.loyaltyTier,
      transactions: {
        items: items.map((tx) => ({
          ...tx,
          points: formatDecimalMoney(tx.points),
        })),
        total,
        page,
        limit,
      },
    };
  }

  async recordTransaction(
    customerId: string,
    dto: RecordLoyaltyTxDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });
    if (!customer) {
      throw new NotFoundException(`Customer ${customerId} not found`);
    }

    if (customer.status === CustomerStatus.BLACKLISTED) {
      throw new ConflictException(
        'Blacklisted customers cannot participate in loyalty transactions',
      );
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, dto.outletId);
    const outlet = await this.prisma.outlet.findUnique({
      where: { id: dto.outletId },
      select: { id: true, businessId: true },
    });
    if (!outlet || outlet.businessId !== customer.businessId) {
      throw new BadRequestException('Outlet does not belong to customer business');
    }

    const rawPoints = new Prisma.Decimal(dto.points).toDecimalPlaces(
      2,
      Prisma.Decimal.ROUND_HALF_UP,
    );
    if (rawPoints.equals(ZERO)) {
      throw new BadRequestException('Loyalty points must be non-zero');
    }

    let deltaPoints: Prisma.Decimal;
    if (dto.txType === LoyaltyTxType.EARN || dto.txType === LoyaltyTxType.REFERRAL_BONUS) {
      if (rawPoints.lessThanOrEqualTo(ZERO)) {
        throw new BadRequestException(`${dto.txType} points must be greater than zero`);
      }
      deltaPoints = rawPoints;
    } else if (dto.txType === LoyaltyTxType.REDEEM || dto.txType === LoyaltyTxType.EXPIRY) {
      const magnitude = rawPoints.abs();
      if (magnitude.lessThanOrEqualTo(ZERO)) {
        throw new BadRequestException(`${dto.txType} points must be greater than zero`);
      }
      deltaPoints = magnitude.neg();
    } else {
      deltaPoints = rawPoints;
    }

    const txResult = await this.prisma.$transaction(async (tx) => {
      const currentCustomer = await tx.customer.findUnique({
        where: { id: customerId },
      });
      if (!currentCustomer) {
        throw new NotFoundException(`Customer ${customerId} not found`);
      }

      const newBalance = currentCustomer.loyaltyPoints
        .plus(deltaPoints)
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

      if (newBalance.lt(ZERO)) {
        throw new BadRequestException(
          `Insufficient loyalty points (available: ${formatDecimalMoney(currentCustomer.loyaltyPoints)})`,
        );
      }

      const ledgerEntry = await tx.loyaltyTransaction.create({
        data: {
          customerId,
          outletId: dto.outletId,
          txType: dto.txType,
          points: deltaPoints,
          orderId: dto.orderId ?? null,
          referenceType: dto.referenceType ?? null,
          referenceId: dto.referenceId ?? null,
          notes: dto.notes ?? null,
          expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
          createdById: actor.id,
        },
      });

      await tx.customer.update({
        where: { id: customerId },
        data: { loyaltyPoints: newBalance },
      });

      const evaluatedTier = await this.tierEvaluation.evaluateAndUpdateTier(
        tx,
        currentCustomer.businessId,
        customerId,
        newBalance,
        currentCustomer.loyaltyTier,
      );

      return {
        ledgerEntry,
        newBalance,
        loyaltyTier: evaluatedTier?.name ?? currentCustomer.loyaltyTier,
      };
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: customer.businessId,
      outletId: dto.outletId,
      action: 'loyalty.transaction_recorded',
      targetType: 'LOYALTY_TRANSACTION',
      targetId: txResult.ledgerEntry.id,
      status: 'SUCCESS',
      metadata: {
        customerId,
        txType: dto.txType,
        points: formatDecimalMoney(deltaPoints),
        balanceAfter: formatDecimalMoney(txResult.newBalance),
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return {
      transaction: {
        ...txResult.ledgerEntry,
        points: formatDecimalMoney(txResult.ledgerEntry.points),
      },
      loyaltyPoints: formatDecimalMoney(txResult.newBalance),
      loyaltyTier: txResult.loyaltyTier,
    };
  }

  async redeemPoints(
    customerId: string,
    dto: RedeemLoyaltyDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    const amount = new Prisma.Decimal(dto.points).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    if (amount.lessThanOrEqualTo(ZERO)) {
      throw new BadRequestException('Redeem points must be greater than zero');
    }

    return this.recordTransaction(
      customerId,
      {
        outletId: dto.outletId,
        txType: LoyaltyTxType.REDEEM,
        points: formatDecimalMoney(amount),
        orderId: dto.orderId,
        referenceType: dto.orderId ? 'ORDER' : 'MANUAL_REDEEM',
        referenceId: dto.orderId,
        notes: dto.notes,
      },
      actor,
      meta,
    );
  }

  /**
   * Non-fatal integration hook called when an order transitions to COMPLETED.
   * Increments customer visit metrics, awards tier-multiplied loyalty points
   * idempotently (once per orderId), and re-evaluates tier.
   */
  async earnPointsForCompletedOrder(orderId: string): Promise<void> {
    try {
      const order = await this.prisma.order.findUnique({
        where: { id: orderId },
        select: {
          id: true,
          businessId: true,
          outletId: true,
          customerId: true,
          guestPhone: true,
          status: true,
          totalAmount: true,
          outlet: {
            select: {
              settings: {
                select: {
                  preferences: true,
                },
              },
            },
          },
        },
      });

      if (!order || order.status !== OrderStatus.COMPLETED) {
        return;
      }

      let targetCustomerId = order.customerId;
      if (!targetCustomerId && order.guestPhone) {
        const matched = await this.prisma.customer.findFirst({
          where: {
            businessId: order.businessId,
            phone: order.guestPhone,
            status: CustomerStatus.ACTIVE,
          },
          select: { id: true },
        });
        targetCustomerId = matched?.id ?? null;
      }

      if (!targetCustomerId) {
        return;
      }

      const existingEarn = await this.prisma.loyaltyTransaction.findFirst({
        where: { orderId: order.id, txType: LoyaltyTxType.EARN },
        select: { id: true },
      });
      if (existingEarn) {
        return;
      }

      const earnRate = resolveEarnRateFromPreferences(order.outlet?.settings?.preferences);
      const now = new Date();

      await this.prisma.$transaction(async (tx) => {
        const customer = await tx.customer.findUnique({
          where: { id: targetCustomerId },
        });
        if (!customer || customer.status !== CustomerStatus.ACTIVE) {
          return;
        }

        let multiplier = new Prisma.Decimal('1.00');
        if (customer.loyaltyTier) {
          const tier = await tx.loyaltyTier.findFirst({
            where: { businessId: customer.businessId, name: customer.loyaltyTier },
            select: { multiplier: true },
          });
          if (tier) {
            multiplier = tier.multiplier;
          }
        }

        const earnedPoints = new Prisma.Decimal(order.totalAmount)
          .mul(earnRate)
          .mul(multiplier)
          .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

        const newBalance = customer.loyaltyPoints
          .plus(earnedPoints)
          .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

        await tx.customer.update({
          where: { id: customer.id },
          data: {
            totalVisits: { increment: 1 },
            totalSpend: customer.totalSpend.plus(order.totalAmount).toDecimalPlaces(2),
            firstVisitAt: customer.firstVisitAt ?? now,
            lastVisitAt: now,
            loyaltyPoints: newBalance,
          },
        });

        if (earnedPoints.gt(ZERO)) {
          await tx.loyaltyTransaction.create({
            data: {
              customerId: customer.id,
              outletId: order.outletId,
              txType: LoyaltyTxType.EARN,
              points: earnedPoints,
              orderId: order.id,
              referenceType: 'ORDER',
              referenceId: order.id,
              notes: `Loyalty points earned for completed order ${order.id}`,
            },
          });
        }

        await this.tierEvaluation.evaluateAndUpdateTier(
          tx,
          customer.businessId,
          customer.id,
          newBalance,
          customer.loyaltyTier,
        );
      });
    } catch (err) {
      this.logger.error(
        `LoyaltyService: failed to earn points for order ${orderId}: ${String(err)}`,
      );
    }
  }
}
