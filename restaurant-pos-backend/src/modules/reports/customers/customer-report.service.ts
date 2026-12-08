import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { LoyaltyTxType, OrderStatus, Prisma } from '../../../generated/prisma/client.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import { parseMandatoryDateRange } from '../utils/report-date.util.js';

const ZERO = new Prisma.Decimal('0.00');

@Injectable()
export class CustomerReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async getNewVsRepeat(outletId: string, fromRaw: string, toRaw: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { from, to } = parseMandatoryDateRange(fromRaw, toRaw);

    const orders = await this.prisma.order.findMany({
      where: {
        outletId,
        status: OrderStatus.COMPLETED,
        createdAt: { gte: from, lte: to },
      },
      select: {
        customerId: true,
        totalAmount: true,
      },
    });

    const customerIds = Array.from(
      new Set(orders.map((o) => o.customerId).filter((id): id is string => Boolean(id))),
    );
    const customers =
      customerIds.length > 0
        ? await this.prisma.customer.findMany({
            where: { id: { in: customerIds } },
            select: { id: true, firstVisitAt: true },
          })
        : [];
    const firstVisitMap = new Map(customers.map((c) => [c.id, c.firstVisitAt]));

    let newCustomerOrders = 0;
    let repeatCustomerOrders = 0;
    let anonymousOrders = 0;
    let newCustomerRevenue = ZERO;
    let repeatCustomerRevenue = ZERO;

    for (const order of orders) {
      if (!order.customerId) {
        anonymousOrders += 1;
        continue;
      }
      const firstVisit = firstVisitMap.get(order.customerId);
      if (firstVisit && firstVisit >= from && firstVisit <= to) {
        newCustomerOrders += 1;
        newCustomerRevenue = newCustomerRevenue.plus(order.totalAmount);
      } else {
        repeatCustomerOrders += 1;
        repeatCustomerRevenue = repeatCustomerRevenue.plus(order.totalAmount);
      }
    }

    return {
      outletId,
      from,
      to,
      totalCompletedOrders: orders.length,
      newCustomerOrders,
      repeatCustomerOrders,
      anonymousOrders,
      newCustomerRevenue: formatDecimalMoney(newCustomerRevenue),
      repeatCustomerRevenue: formatDecimalMoney(repeatCustomerRevenue),
    };
  }

  async getLoyaltyLiability(outletId: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true, businessId: true },
    });
    if (!outlet) {
      throw new NotFoundException(`Outlet ${outletId} not found`);
    }

    const [customers, transactions] = await Promise.all([
      this.prisma.customer.findMany({
        where: { businessId: outlet.businessId },
        select: { loyaltyPoints: true },
      }),
      this.prisma.loyaltyTransaction.findMany({
        where: { outletId },
        select: { txType: true, points: true },
      }),
    ]);

    let outstandingPoints = ZERO;
    for (const c of customers) {
      outstandingPoints = outstandingPoints.plus(c.loyaltyPoints);
    }

    let outletPointsEarned = ZERO;
    let outletPointsRedeemed = ZERO;
    for (const tx of transactions) {
      if (tx.txType === LoyaltyTxType.EARN || tx.txType === LoyaltyTxType.REFERRAL_BONUS) {
        outletPointsEarned = outletPointsEarned.plus(tx.points);
      } else if (tx.txType === LoyaltyTxType.REDEEM) {
        outletPointsRedeemed = outletPointsRedeemed.plus(tx.points.abs());
      }
    }

    return {
      outletId,
      businessId: outlet.businessId,
      activeCustomersWithPoints: customers.filter((c) => c.loyaltyPoints.gt(ZERO)).length,
      totalOutstandingPoints: formatDecimalMoney(outstandingPoints),
      outletPointsEarned: formatDecimalMoney(outletPointsEarned),
      outletPointsRedeemed: formatDecimalMoney(outletPointsRedeemed),
    };
  }

  async getFeedbackSummary(
    outletId: string,
    fromRaw: string,
    toRaw: string,
    actor: AuthenticatedUser,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { from, to } = parseMandatoryDateRange(fromRaw, toRaw);

    const feedbacks = await this.prisma.customerFeedback.findMany({
      where: {
        outletId,
        createdAt: { gte: from, lte: to },
      },
      select: {
        rating: true,
        status: true,
      },
    });

    const ratingCounts: Record<string, number> = {
      ONE: 0,
      TWO: 0,
      THREE: 0,
      FOUR: 0,
      FIVE: 0,
    };
    const statusCounts: Record<string, number> = {
      OPEN: 0,
      ACKNOWLEDGED: 0,
      RESOLVED: 0,
      CLOSED: 0,
    };
    const ratingWeight: Record<string, number> = {
      ONE: 1,
      TWO: 2,
      THREE: 3,
      FOUR: 4,
      FIVE: 5,
    };

    let ratingSum = 0;
    for (const fb of feedbacks) {
      ratingCounts[fb.rating] = (ratingCounts[fb.rating] ?? 0) + 1;
      statusCounts[fb.status] = (statusCounts[fb.status] ?? 0) + 1;
      ratingSum += ratingWeight[fb.rating] ?? 0;
    }

    const averageRating =
      feedbacks.length > 0
        ? new Prisma.Decimal(ratingSum)
            .div(feedbacks.length)
            .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
        : ZERO;

    return {
      outletId,
      from,
      to,
      totalFeedbacks: feedbacks.length,
      averageRating: formatDecimalMoney(averageRating),
      byRating: ratingCounts,
      byStatus: statusCounts,
    };
  }
}
