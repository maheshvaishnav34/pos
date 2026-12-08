import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import type { PrismaService } from '../../../database/prisma.service.js';

export interface EvaluatedTierResult {
  name: string;
  multiplier: Prisma.Decimal;
}

@Injectable()
export class TierEvaluationService {
  async evaluateAndUpdateTier(
    db: PrismaService | Prisma.TransactionClient,
    businessId: string,
    customerId: string,
    loyaltyPoints: Prisma.Decimal,
    currentTierName: string | null,
  ): Promise<EvaluatedTierResult | null> {
    const tiers = await db.loyaltyTier.findMany({
      where: { businessId },
      orderBy: { minimumPoints: 'desc' },
    });

    if (tiers.length === 0) {
      return null;
    }

    const matched =
      tiers.find((tier) => loyaltyPoints.gte(tier.minimumPoints)) ??
      tiers.find((tier) => tier.isDefault) ??
      tiers[tiers.length - 1];

    if (matched.name !== currentTierName) {
      await db.customer.update({
        where: { id: customerId },
        data: { loyaltyTier: matched.name },
      });
    }

    return {
      name: matched.name,
      multiplier: matched.multiplier,
    };
  }
}
