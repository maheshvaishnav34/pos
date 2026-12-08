import { Injectable, Logger } from '@nestjs/common';
import { Prisma, StockMovementType } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { StockService } from './stock.service.js';

@Injectable()
export class StockDeductionService {
  private readonly logger = new Logger(StockDeductionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stockService: StockService,
  ) {}

  /**
   * Called when an order is marked COMPLETED.
   * Reads RecipeIngredient for each completed order item and
   * writes StockLedger SALE_DEDUCTION entries atomically.
   */
  async deductForOrder(orderId: string): Promise<void> {
    try {
      const order = await this.prisma.order.findUnique({
        where: { id: orderId },
        select: {
          outletId: true,
          items: {
            where: { status: { not: 'CANCELLED' } },
            select: {
              menuItemId: true,
              quantity: true,
            },
          },
        },
      });

      if (!order) {
        this.logger.warn(`StockDeductionService: order ${orderId} not found — skipping`);
        return;
      }

      const { outletId, items } = order;

      // Aggregate qty per menuItem (handle multiple items of same type)
      const menuItemQtyMap = new Map<string, Prisma.Decimal>();
      for (const item of items) {
        const existing = menuItemQtyMap.get(item.menuItemId) ?? new Prisma.Decimal('0');
        menuItemQtyMap.set(item.menuItemId, existing.add(new Prisma.Decimal(item.quantity)));
      }

      if (menuItemQtyMap.size === 0) return;

      // Load all recipes
      const menuItemIds = Array.from(menuItemQtyMap.keys());
      const recipeIngredients = await this.prisma.recipeIngredient.findMany({
        where: { menuItemId: { in: menuItemIds } },
        select: {
          menuItemId: true,
          ingredientId: true,
          subRecipeId: true,
          quantity: true,
          yieldPercent: true,
          wastagePercent: true,
          subRecipe: {
            select: {
              yieldQty: true,
              prepLossPercent: true,
              ingredients: {
                select: {
                  ingredientId: true,
                  quantity: true,
                  wastagePercent: true,
                },
              },
            },
          },
        },
      });

      if (recipeIngredients.length === 0) return;

      // Aggregate deduction per ingredient (expanding multi-stage sub-recipes)
      const ingredientDeductionMap = new Map<string, Prisma.Decimal>();
      const hundred = new Prisma.Decimal('100');

      const addDeduction = (ingredientId: string, qty: Prisma.Decimal) => {
        const existing = ingredientDeductionMap.get(ingredientId) ?? new Prisma.Decimal('0');
        ingredientDeductionMap.set(ingredientId, existing.add(qty));
      };

      for (const ri of recipeIngredients) {
        const orderedQty = menuItemQtyMap.get(ri.menuItemId) ?? new Prisma.Decimal('0');
        const effectiveQty = ri.quantity
          .mul(ri.yieldPercent.div(hundred))
          .mul(new Prisma.Decimal('1').add(ri.wastagePercent.div(hundred)))
          .mul(orderedQty);

        if (ri.ingredientId) {
          addDeduction(ri.ingredientId, effectiveQty);
        } else if (ri.subRecipe && ri.subRecipe.yieldQty.gt(0)) {
          const batchFactor = effectiveQty.div(ri.subRecipe.yieldQty);
          for (const subIng of ri.subRecipe.ingredients) {
            const subQty = subIng.quantity
              .mul(new Prisma.Decimal('1').add(subIng.wastagePercent.div(hundred)))
              .mul(batchFactor);
            addDeduction(subIng.ingredientId, subQty);
          }
        }
      }

      // Write deductions in a transaction (including FIFO StockBatch consumption & stock-linked availability)
      await this.prisma.$transaction(async (tx) => {
        for (const [ingredientId, deductQty] of ingredientDeductionMap) {
          const balance = await tx.stockBalance.findUnique({
            where: { outletId_ingredientId: { outletId, ingredientId } },
          });

          const avgCost = balance?.avgCost ?? new Prisma.Decimal('0');

          await tx.stockLedger.create({
            data: {
              outletId,
              ingredientId,
              movementType: StockMovementType.SALE_DEDUCTION,
              qty: deductQty.neg(),
              unitCost: avgCost,
              totalCost: deductQty.mul(avgCost).neg(),
              referenceType: 'ORDER',
              referenceId: orderId,
              performedById: null,
              notes: `Auto-deducted for order ${orderId}`,
            },
          });

          // FIFO StockBatch deduction
          let remainingToDeduct = deductQty;
          const batches =
            (await tx.stockBatch?.findMany({
              where: { outletId, ingredientId, remainingQty: { gt: 0 } },
              orderBy: { receivedAt: 'asc' },
            })) ?? [];
          for (const batch of batches) {
            if (remainingToDeduct.lte(0)) break;
            const consume = Prisma.Decimal.min(batch.remainingQty, remainingToDeduct);
            await tx.stockBatch?.update({
              where: { id: batch.id },
              data: { remainingQty: batch.remainingQty.sub(consume) },
            });
            remainingToDeduct = remainingToDeduct.sub(consume);
          }

          const updatedBalance = await this.stockService.upsertBalance(
            tx,
            outletId,
            ingredientId,
            deductQty.neg(),
            avgCost,
          );

          await this.stockService.maybeCreateAlert(
            tx,
            outletId,
            ingredientId,
            updatedBalance.currentQty,
          );

          // Stock-linked auto menu unavailability when stock hits <= 0
          if (updatedBalance.currentQty.lte(0)) {
            const linkedRecipes =
              (await tx.recipeIngredient?.findMany({
                where: {
                  ingredientId,
                  menuItem: { autoToggleByStock: true },
                },
                select: { menuItemId: true, menuItem: { select: { businessId: true } } },
              })) ?? [];
            for (const lr of linkedRecipes) {
              const existingAv = await tx.menuAvailability.findFirst({
                where: {
                  businessId: lr.menuItem.businessId,
                  outletId,
                  menuItemId: lr.menuItemId,
                },
              });
              if (existingAv) {
                await tx.menuAvailability.update({
                  where: { id: existingAv.id },
                  data: {
                    isManuallyEnabled: false,
                    stockStatus: 'SOLD_OUT',
                    unavailableReason: 'Auto-disabled due to zero ingredient stock',
                  },
                });
              } else {
                await tx.menuAvailability.create({
                  data: {
                    businessId: lr.menuItem.businessId,
                    outletId,
                    menuItemId: lr.menuItemId,
                    isManuallyEnabled: false,
                    stockStatus: 'SOLD_OUT',
                    unavailableReason: 'Auto-disabled due to zero ingredient stock',
                  },
                });
              }
            }
          }
        }
      });
    } catch (err) {
      // Non-fatal: log and continue — do not block order completion
      this.logger.error(
        `StockDeductionService: failed to deduct stock for order ${orderId}: ${String(err)}`,
      );
    }
  }
}
