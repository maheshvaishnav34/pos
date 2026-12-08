import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  GrnStatus,
  Prisma,
  PurchaseOrderStatus,
  QualityStatus,
  StockMovementType,
} from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type { CreateGrnDto, ListGrnQueryDto } from '../dto/purchase-order.dto.js';
import { StockService } from '../stock/stock.service.js';

@Injectable()
export class GrnService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly stockService: StockService,
  ) {}

  async create(outletId: string, dto: CreateGrnDto, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const po = await this.prisma.purchaseOrder.findFirst({
      where: { id: dto.purchaseOrderId, outletId },
      include: { items: true },
    });
    if (!po) {
      throw new NotFoundException(`PurchaseOrder ${dto.purchaseOrderId} not found in outlet`);
    }

    if (
      po.status !== PurchaseOrderStatus.APPROVED &&
      po.status !== PurchaseOrderStatus.PARTIALLY_RECEIVED
    ) {
      throw new ConflictException(
        `GRN can only be created for APPROVED or PARTIALLY_RECEIVED purchase orders (current: ${po.status})`,
      );
    }

    const poItemIds = new Set(po.items.map((item) => item.id));
    for (const item of dto.items) {
      if (!poItemIds.has(item.purchaseOrderItemId)) {
        throw new BadRequestException(
          `PurchaseOrderItem ${item.purchaseOrderItemId} does not belong to PO ${po.id}`,
        );
      }
    }

    const count = await this.prisma.goodsReceipt.count({ where: { outletId } });
    const grnNumber = `GRN-${String(count + 1).padStart(5, '0')}`;

    const itemsData = dto.items.map((item) => {
      const receivedQty = new Prisma.Decimal(item.receivedQty);
      const unitCost = new Prisma.Decimal(item.unitCost);
      const totalCost = receivedQty.mul(unitCost);
      return {
        purchaseOrderItemId: item.purchaseOrderItemId,
        ingredientId: item.ingredientId,
        receivedQty,
        unit: item.unit,
        unitCost,
        totalCost,
        batchNumber: item.batchNumber ?? null,
        expiryDate: item.expiryDate ? new Date(item.expiryDate) : null,
        qualityStatus: item.qualityStatus,
        rejectionReason: item.rejectionReason ?? null,
      };
    });

    return this.prisma.goodsReceipt.create({
      data: {
        outletId,
        purchaseOrderId: po.id,
        grnNumber,
        status: GrnStatus.DRAFT,
        receivedById: actor.id,
        notes: dto.notes ?? null,
        items: {
          create: itemsData,
        },
      },
      include: {
        items: { include: { ingredient: { select: { id: true, name: true, code: true } } } },
      },
    });
  }

  async findAll(outletId: string, query: ListGrnQueryDto, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.GoodsReceiptWhereInput = { outletId };
    if (query.status) {
      where.status = query.status as GrnStatus;
    }
    if (query.purchaseOrderId) {
      where.purchaseOrderId = query.purchaseOrderId;
    }

    const [items, total] = await Promise.all([
      this.prisma.goodsReceipt.findMany({
        where,
        include: {
          purchaseOrder: { select: { id: true, poNumber: true, status: true } },
          items: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.goodsReceipt.count({ where }),
    ]);

    return { items, total, page, limit };
  }

  async findOne(outletId: string, id: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const grn = await this.prisma.goodsReceipt.findFirst({
      where: { id, outletId },
      include: {
        purchaseOrder: true,
        items: {
          include: { ingredient: { select: { id: true, name: true, code: true, unit: true } } },
        },
      },
    });
    if (!grn) {
      throw new NotFoundException(`GoodsReceipt ${id} not found`);
    }
    return grn;
  }

  async confirm(id: string, actor: AuthenticatedUser) {
    const grn = await this.prisma.goodsReceipt.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!grn) {
      throw new NotFoundException(`GoodsReceipt ${id} not found`);
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, grn.outletId);

    if (grn.status !== GrnStatus.DRAFT) {
      throw new ConflictException(`Only DRAFT GRNs can be confirmed (current: ${grn.status})`);
    }

    return this.prisma.$transaction(async (tx) => {
      for (const item of grn.items) {
        if (item.qualityStatus === QualityStatus.REJECTED || item.receivedQty.lte(0)) {
          continue;
        }

        await tx.stockLedger.create({
          data: {
            outletId: grn.outletId,
            ingredientId: item.ingredientId,
            movementType: StockMovementType.PURCHASE,
            qty: item.receivedQty,
            unitCost: item.unitCost,
            totalCost: item.totalCost,
            batchNumber: item.batchNumber ?? null,
            expiryDate: item.expiryDate ?? null,
            referenceType: 'GRN',
            referenceId: grn.id,
            performedById: actor.id,
            notes: `GRN ${grn.grnNumber} confirmed`,
          },
        });

        await this.stockService.upsertBalance(
          tx,
          grn.outletId,
          item.ingredientId,
          item.receivedQty,
          item.unitCost,
        );

        await tx.purchaseOrderItem.update({
          where: { id: item.purchaseOrderItemId },
          data: {
            receivedQty: {
              increment: item.receivedQty,
            },
          },
        });
      }

      const poItems = await tx.purchaseOrderItem.findMany({
        where: { purchaseOrderId: grn.purchaseOrderId },
      });

      const allFullyReceived =
        poItems.length > 0 && poItems.every((pi) => pi.receivedQty.gte(pi.orderedQty));
      const anyReceived = poItems.some((pi) => pi.receivedQty.gt(0));

      if (allFullyReceived) {
        await tx.purchaseOrder.update({
          where: { id: grn.purchaseOrderId },
          data: { status: PurchaseOrderStatus.RECEIVED },
        });
      } else if (anyReceived) {
        await tx.purchaseOrder.update({
          where: { id: grn.purchaseOrderId },
          data: { status: PurchaseOrderStatus.PARTIALLY_RECEIVED },
        });
      }

      return tx.goodsReceipt.update({
        where: { id: grn.id },
        data: { status: GrnStatus.CONFIRMED },
        include: {
          items: true,
          purchaseOrder: { select: { id: true, poNumber: true, status: true } },
        },
      });
    });
  }
}
