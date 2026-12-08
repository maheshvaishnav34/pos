import { Injectable, Logger, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../database/prisma.service.js';
import { StockAlertType } from '../generated/prisma/client.js';

@Injectable()
export class StockAlertCheckJob {
  private readonly logger = new Logger(StockAlertCheckJob.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly eventEmitter?: EventEmitter2,
  ) {}

  /**
   * Periodic check every 15 minutes comparing StockBalance against Ingredient.reorderLevel
   * and raising unacknowledged LOW_STOCK / OUT_OF_STOCK alerts when needed.
   */
  @Cron('*/15 * * * *')
  async checkLowStockBalances(): Promise<number> {
    let createdCount = 0;
    try {
      const balances = await this.prisma.stockBalance.findMany({
        include: {
          ingredient: {
            select: { id: true, reorderLevel: true, isActive: true },
          },
        },
      });

      for (const balance of balances) {
        if (!balance.ingredient.isActive) {
          continue;
        }
        const alertType = balance.currentQty.lte(0)
          ? StockAlertType.OUT_OF_STOCK
          : balance.currentQty.lte(balance.ingredient.reorderLevel)
            ? StockAlertType.LOW_STOCK
            : null;

        if (!alertType) {
          continue;
        }

        const existing = await this.prisma.stockAlert.findFirst({
          where: {
            outletId: balance.outletId,
            ingredientId: balance.ingredientId,
            alertType,
            isAcknowledged: false,
          },
          select: { id: true },
        });

        if (!existing) {
          await this.prisma.stockAlert.create({
            data: {
              outletId: balance.outletId,
              ingredientId: balance.ingredientId,
              alertType,
              currentQty: balance.currentQty,
              thresholdQty: balance.ingredient.reorderLevel,
            },
          });
          this.eventEmitter?.emit('stock.low_stock', {
            outletId: balance.outletId,
            ingredientId: balance.ingredientId,
            alertType,
          });
          createdCount += 1;
        }
      }
    } catch (err) {
      this.logger.error(`StockAlertCheckJob failed: ${String(err)}`);
    }
    return createdCount;
  }
}
