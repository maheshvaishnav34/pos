import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, StockMovementType } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type {
  AdjustStockDto,
  TransferStockDto,
  ListStockQueryDto,
  ListLedgerQueryDto,
} from '../dto/stock.dto.js';

const MANUAL_ADJUSTMENT_TYPES: StockMovementType[] = [
  StockMovementType.MANUAL_ADJUSTMENT,
  StockMovementType.WASTAGE,
  StockMovementType.OPENING,
  StockMovementType.STAFF_MEAL,
  StockMovementType.COMPLIMENTARY,
];

@Injectable()
export class StockService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async listBalances(outletId: string, query: ListStockQueryDto, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.StockBalanceWhereInput = { outletId };
    if (query.search) {
      where.ingredient = {
        OR: [
          { name: { contains: query.search, mode: 'insensitive' } },
          { code: { contains: query.search, mode: 'insensitive' } },
        ],
      };
    }

    const [items, total] = await Promise.all([
      this.prisma.stockBalance.findMany({
        where,
        include: {
          ingredient: { select: { name: true, code: true, unit: true, reorderLevel: true } },
        },
        orderBy: { ingredient: { name: 'asc' } },
        skip,
        take: limit,
      }),
      this.prisma.stockBalance.count({ where }),
    ]);

    return { items, total, page, limit };
  }

  async adjustStock(outletId: string, dto: AdjustStockDto, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    if (!MANUAL_ADJUSTMENT_TYPES.includes(dto.movementType)) {
      throw new BadRequestException(
        `Movement type ${dto.movementType} is not allowed for manual adjustment`,
      );
    }

    const ingredient = await this.prisma.ingredient.findFirst({
      where: { id: dto.ingredientId, isActive: true },
      select: { id: true, businessId: true },
    });
    if (!ingredient) throw new NotFoundException(`Ingredient ${dto.ingredientId} not found`);

    const qty = new Prisma.Decimal(dto.qty);
    const unitCost =
      dto.unitCost !== undefined ? new Prisma.Decimal(dto.unitCost) : new Prisma.Decimal('0');
    const totalCost = qty.mul(unitCost);

    // Deduction types decrease stock (negative qty in ledger)
    const deductionTypes = new Set<StockMovementType>([
      StockMovementType.WASTAGE,
      StockMovementType.STAFF_MEAL,
      StockMovementType.COMPLIMENTARY,
    ]);
    const isDeduction = deductionTypes.has(dto.movementType);

    const signedQty = isDeduction ? qty.neg() : qty;

    return this.prisma.$transaction(async (tx) => {
      await tx.stockLedger.create({
        data: {
          outletId,
          ingredientId: dto.ingredientId,
          movementType: dto.movementType,
          qty: signedQty,
          unitCost,
          totalCost: isDeduction ? totalCost.neg() : totalCost,
          batchNumber: dto.batchNumber ?? null,
          expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
          notes: dto.notes ?? null,
          performedById: actor.id,
        },
      });

      return this.upsertBalance(tx, outletId, dto.ingredientId, signedQty, unitCost);
    });
  }

  async transferStock(outletId: string, dto: TransferStockDto, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    await this.tenantAuth.assertCanAccessOutlet(actor, dto.destinationOutletId);

    if (outletId === dto.destinationOutletId) {
      throw new BadRequestException('Source and destination outlets must be different');
    }

    const ingredient = await this.prisma.ingredient.findFirst({
      where: { id: dto.ingredientId, isActive: true },
      select: { id: true },
    });
    if (!ingredient) throw new NotFoundException(`Ingredient ${dto.ingredientId} not found`);

    const qty = new Prisma.Decimal(dto.qty);

    // Check source has enough stock
    const sourceBalance = await this.prisma.stockBalance.findUnique({
      where: { outletId_ingredientId: { outletId, ingredientId: dto.ingredientId } },
    });
    if (!sourceBalance || sourceBalance.currentQty.lt(qty)) {
      throw new BadRequestException('Insufficient stock in source outlet');
    }

    return this.prisma.$transaction(async (tx) => {
      // TRANSFER_OUT from source (negative)
      await tx.stockLedger.create({
        data: {
          outletId,
          ingredientId: dto.ingredientId,
          movementType: StockMovementType.TRANSFER_OUT,
          qty: qty.neg(),
          unitCost: sourceBalance.avgCost,
          totalCost: qty.mul(sourceBalance.avgCost).neg(),
          batchNumber: dto.batchNumber ?? null,
          notes: dto.notes ?? null,
          performedById: actor.id,
          referenceType: 'TRANSFER',
          referenceId: dto.destinationOutletId,
        },
      });

      // TRANSFER_IN to destination (positive)
      await tx.stockLedger.create({
        data: {
          outletId: dto.destinationOutletId,
          ingredientId: dto.ingredientId,
          movementType: StockMovementType.TRANSFER_IN,
          qty,
          unitCost: sourceBalance.avgCost,
          totalCost: qty.mul(sourceBalance.avgCost),
          batchNumber: dto.batchNumber ?? null,
          notes: dto.notes ?? null,
          performedById: actor.id,
          referenceType: 'TRANSFER',
          referenceId: outletId,
        },
      });

      await this.upsertBalance(tx, outletId, dto.ingredientId, qty.neg(), sourceBalance.avgCost);
      const destBalance = await this.upsertBalance(
        tx,
        dto.destinationOutletId,
        dto.ingredientId,
        qty,
        sourceBalance.avgCost,
      );

      return { transferred: qty, destinationBalance: destBalance };
    });
  }

  async listLedger(outletId: string, query: ListLedgerQueryDto, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 50, 200);
    const skip = (page - 1) * limit;

    const where: Prisma.StockLedgerWhereInput = { outletId };
    if (query.ingredientId) where.ingredientId = query.ingredientId;
    if (query.movementType) where.movementType = query.movementType;

    const [items, total] = await Promise.all([
      this.prisma.stockLedger.findMany({
        where,
        include: {
          ingredient: { select: { name: true, code: true, unit: true } },
          performedBy: { select: { id: true, name: true } },
        },
        orderBy: { performedAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.stockLedger.count({ where }),
    ]);

    return { items, total, page, limit };
  }

  async listAlerts(outletId: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    return this.prisma.stockAlert.findMany({
      where: { outletId, isAcknowledged: false },
      include: { ingredient: { select: { name: true, code: true, unit: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async acknowledgeAlert(alertId: string, actor: AuthenticatedUser) {
    const alert = await this.prisma.stockAlert.findUnique({ where: { id: alertId } });
    if (!alert) throw new NotFoundException(`StockAlert ${alertId} not found`);

    await this.tenantAuth.assertCanAccessOutlet(actor, alert.outletId);

    return this.prisma.stockAlert.update({
      where: { id: alertId },
      data: {
        isAcknowledged: true,
        acknowledgedById: actor.id,
        acknowledgedAt: new Date(),
      },
    });
  }

  /** Upsert StockBalance atomically within a transaction */
  async upsertBalance(
    tx: Prisma.TransactionClient,
    outletId: string,
    ingredientId: string,
    deltaQty: Prisma.Decimal,
    unitCost: Prisma.Decimal,
  ) {
    const existing = await tx.stockBalance.findUnique({
      where: { outletId_ingredientId: { outletId, ingredientId } },
    });

    if (!existing) {
      return tx.stockBalance.create({
        data: {
          outletId,
          ingredientId,
          currentQty: deltaQty,
          avgCost: unitCost,
        },
      });
    }

    const newQty = existing.currentQty.add(deltaQty);
    // Weighted average cost (only on positive additions)
    let newAvgCost = existing.avgCost;
    if (deltaQty.gt(0) && unitCost.gt(0)) {
      const totalValue = existing.currentQty.mul(existing.avgCost).add(deltaQty.mul(unitCost));
      const totalQty = existing.currentQty.add(deltaQty);
      if (totalQty.gt(0)) {
        newAvgCost = totalValue.div(totalQty);
      }
    }

    return tx.stockBalance.update({
      where: { outletId_ingredientId: { outletId, ingredientId } },
      data: { currentQty: newQty, avgCost: newAvgCost },
    });
  }

  /** Create a LOW_STOCK or OUT_OF_STOCK alert if below reorder level */
  async maybeCreateAlert(
    tx: Prisma.TransactionClient,
    outletId: string,
    ingredientId: string,
    currentQty: Prisma.Decimal,
  ) {
    const ingredient = await tx.ingredient.findUnique({
      where: { id: ingredientId },
      select: { reorderLevel: true },
    });
    if (!ingredient) return;

    const alertType = currentQty.lte(0)
      ? ('OUT_OF_STOCK' as const)
      : currentQty.lte(ingredient.reorderLevel)
        ? ('LOW_STOCK' as const)
        : null;

    if (!alertType) return;

    // Only create if no unacknowledged alert exists for same ingredient+outlet+type
    const existing = await tx.stockAlert.findFirst({
      where: { outletId, ingredientId, alertType, isAcknowledged: false },
      select: { id: true },
    });
    if (existing) return;

    await tx.stockAlert.create({
      data: {
        outletId,
        ingredientId,
        alertType,
        currentQty,
        thresholdQty: ingredient.reorderLevel,
      },
    });
  }
}
