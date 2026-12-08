import { HttpException, HttpStatus } from '@nestjs/common';
import type { PrismaService } from '../../database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';

type LimitExecutor = PrismaService | Prisma.TransactionClient;

export async function assertOutletSubscriptionLimit(
  db: LimitExecutor,
  businessId: string,
): Promise<void> {
  const dbPart: Partial<LimitExecutor> = db;
  if (
    typeof dbPart.businessSubscription?.findUnique !== 'function' ||
    typeof dbPart.outlet?.count !== 'function'
  ) {
    return;
  }

  const subscription = await dbPart.businessSubscription.findUnique({
    where: { businessId },
    include: { plan: true },
  });
  if (!subscription) {
    return;
  }

  if (subscription.status === 'SUSPENDED' || subscription.status === 'CANCELLED') {
    throw new HttpException(
      {
        statusCode: HttpStatus.PAYMENT_REQUIRED,
        error: 'Payment Required',
        message: `Business subscription is ${subscription.status}`,
      },
      HttpStatus.PAYMENT_REQUIRED,
    );
  }

  const currentOutlets = await dbPart.outlet.count({
    where: { businessId, isActive: true },
  });

  if (currentOutlets >= subscription.plan.maxOutlets) {
    throw new HttpException(
      {
        statusCode: HttpStatus.PAYMENT_REQUIRED,
        error: 'Payment Required',
        message: `Outlet limit (${subscription.plan.maxOutlets}) reached for subscription plan '${subscription.plan.code}'`,
      },
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
}

export async function assertUserSubscriptionLimit(
  db: LimitExecutor,
  businessIds: Iterable<string>,
): Promise<void> {
  const dbPart: Partial<LimitExecutor> = db;
  if (
    typeof dbPart.businessSubscription?.findUnique !== 'function' ||
    typeof dbPart.businessUser?.count !== 'function'
  ) {
    return;
  }

  for (const businessId of new Set(businessIds)) {
    const subscription = await dbPart.businessSubscription.findUnique({
      where: { businessId },
      include: { plan: true },
    });
    if (!subscription) {
      continue;
    }

    if (subscription.status === 'SUSPENDED' || subscription.status === 'CANCELLED') {
      throw new HttpException(
        {
          statusCode: HttpStatus.PAYMENT_REQUIRED,
          error: 'Payment Required',
          message: `Business subscription is ${subscription.status}`,
        },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    const currentUsers = await dbPart.businessUser.count({
      where: { businessId, isActive: true },
    });

    if (currentUsers >= subscription.plan.maxUsers) {
      throw new HttpException(
        {
          statusCode: HttpStatus.PAYMENT_REQUIRED,
          error: 'Payment Required',
          message: `User limit (${subscription.plan.maxUsers}) reached for subscription plan '${subscription.plan.code}'`,
        },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
  }
}
