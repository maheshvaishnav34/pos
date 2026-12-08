import { createHash } from 'node:crypto';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import {
  OrderItemStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  TableStatus,
} from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import { TenantAuthorizationService } from '../authorization/tenant-authorization.service.js';
import type { RequestMetadata } from '../permissions/permissions.service.js';
import type {
  MergeOrdersDto,
  SplitOrderDto,
  SyncOfflineOrdersDto,
  TransferTableDto,
} from './dto/order-operations.dto.js';

@Injectable()
export class OrderOperationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  async splitOrder(
    orderId: string,
    dto: SplitOrderDto,
    actor: AuthenticatedUser,
    meta?: RequestMetadata,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    await this.tenantAuth.assertCanAccessOutlet(actor, order.outletId);

    if (order.status === OrderStatus.COMPLETED || order.status === OrderStatus.VOIDED) {
      throw new BadRequestException('Cannot split a settled or voided order');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const childOrderNumber = `${order.orderNumber}-S${Date.now().toString().slice(-3)}`;

      if (dto.mode === 'ITEMS') {
        const ids = dto.itemIds ?? [];
        if (ids.length === 0) {
          throw new BadRequestException('itemIds is required when splitting by ITEMS');
        }
        const selected = order.items.filter((i) => ids.includes(i.id));
        if (selected.length === 0 || selected.length >= order.items.length) {
          throw new BadRequestException('Select a strict subset of items to split');
        }

        const splitSubtotal = selected.reduce(
          (acc, i) => acc.add(i.lineTotal),
          new Prisma.Decimal(0),
        );

        const childOrder = await tx.order.create({
          data: {
            businessId: order.businessId,
            outletId: order.outletId,
            orderNumber: childOrderNumber,
            orderType: order.orderType,
            status: order.status,
            taxMode: order.taxMode,
            tableId: order.tableId,
            sectionId: order.sectionId,
            customerId: order.customerId,
            guestName: order.guestName,
            guestPhone: order.guestPhone,
            subtotal: splitSubtotal,
            totalAmount: splitSubtotal,
            balanceDue: splitSubtotal,
            createdById: actor.id,
          },
        });

        await tx.orderItem.updateMany({
          where: { id: { in: selected.map((s) => s.id) } },
          data: { orderId: childOrder.id },
        });

        const remainingSubtotal = order.subtotal.sub(splitSubtotal).toDecimalPlaces(2);
        const remainingTotal = Prisma.Decimal.max(
          new Prisma.Decimal(0),
          order.totalAmount.sub(splitSubtotal),
        ).toDecimalPlaces(2);

        const parentUpdated = await tx.order.update({
          where: { id: order.id },
          data: {
            subtotal: remainingSubtotal,
            totalAmount: remainingTotal,
            balanceDue: Prisma.Decimal.max(
              new Prisma.Decimal(0),
              remainingTotal.sub(order.paidAmount),
            ),
          },
          include: { items: true },
        });

        return { parentOrder: parentUpdated, splitOrder: childOrder };
      }

      // Split by AMOUNT
      const amount = new Prisma.Decimal(dto.splitAmount ?? '0');
      if (amount.lte(0) || amount.gte(order.balanceDue)) {
        throw new BadRequestException('splitAmount must be > 0 and less than order balanceDue');
      }

      const childOrder = await tx.order.create({
        data: {
          businessId: order.businessId,
          outletId: order.outletId,
          orderNumber: childOrderNumber,
          orderType: order.orderType,
          status: order.status,
          taxMode: order.taxMode,
          tableId: order.tableId,
          sectionId: order.sectionId,
          guestName: order.guestName,
          subtotal: amount,
          totalAmount: amount,
          balanceDue: amount,
          notes: `Split amount from ${order.orderNumber}`,
          createdById: actor.id,
        },
      });

      const remaining = order.totalAmount.sub(amount).toDecimalPlaces(2);
      const parentUpdated = await tx.order.update({
        where: { id: order.id },
        data: {
          totalAmount: remaining,
          balanceDue: Prisma.Decimal.max(new Prisma.Decimal(0), remaining.sub(order.paidAmount)),
        },
        include: { items: true },
      });

      return { parentOrder: parentUpdated, splitOrder: childOrder };
    });

    await this.auditService.log({
      businessId: order.businessId,
      outletId: order.outletId,
      actorUserId: actor.id,
      action: 'order.split',
      targetType: 'Order',
      targetId: order.id,
      status: 'SUCCESS',
      metadata: { mode: dto.mode, childOrderId: result.splitOrder.id },
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    return result;
  }

  async mergeOrders(dto: MergeOrdersDto, actor: AuthenticatedUser, meta?: RequestMetadata) {
    const target = await this.prisma.order.findUnique({ where: { id: dto.targetOrderId } });
    if (!target) throw new NotFoundException('Target order not found');
    await this.tenantAuth.assertCanAccessOutlet(actor, target.outletId);

    const sources = await this.prisma.order.findMany({
      where: {
        id: { in: dto.sourceOrderIds.filter((id) => id !== dto.targetOrderId) },
        outletId: target.outletId,
        status: { notIn: [OrderStatus.COMPLETED, OrderStatus.CANCELLED, OrderStatus.VOIDED] },
      },
      include: { items: true },
    });

    if (sources.length === 0) {
      throw new BadRequestException('No eligible source orders found to merge');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      let addedSubtotal = new Prisma.Decimal(0);
      for (const src of sources) {
        await tx.orderItem.updateMany({
          where: { orderId: src.id },
          data: { orderId: target.id },
        });
        addedSubtotal = addedSubtotal.add(src.subtotal);
        await tx.order.update({
          where: { id: src.id },
          data: {
            status: OrderStatus.CANCELLED,
            cancelledAt: new Date(),
            cancelReason: `Merged into ${target.orderNumber}`,
          },
        });
      }

      const nextSubtotal = target.subtotal.add(addedSubtotal).toDecimalPlaces(2);
      const nextTotal = target.totalAmount.add(addedSubtotal).toDecimalPlaces(2);

      return tx.order.update({
        where: { id: target.id },
        data: {
          subtotal: nextSubtotal,
          totalAmount: nextTotal,
          balanceDue: Prisma.Decimal.max(new Prisma.Decimal(0), nextTotal.sub(target.paidAmount)),
        },
        include: { items: true },
      });
    });

    await this.auditService.log({
      businessId: target.businessId,
      outletId: target.outletId,
      actorUserId: actor.id,
      action: 'order.merged',
      targetType: 'Order',
      targetId: target.id,
      status: 'SUCCESS',
      metadata: { mergedOrderIds: sources.map((s) => s.id) },
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    return updated;
  }

  async transferTable(
    orderId: string,
    dto: TransferTableDto,
    actor: AuthenticatedUser,
    meta?: RequestMetadata,
  ) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    await this.tenantAuth.assertCanAccessOutlet(actor, order.outletId);

    const toTable = await this.prisma.table.findFirst({
      where: { id: dto.toTableId, outletId: order.outletId, isActive: true },
    });
    if (!toTable) throw new NotFoundException('Destination table not found');

    const previousTableId = order.tableId;

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          tableId: toTable.id,
          sectionId: toTable.sectionId,
        },
        include: { items: true },
      });

      await tx.table.update({
        where: { id: toTable.id },
        data: { status: TableStatus.OCCUPIED },
      });

      if (previousTableId && previousTableId !== toTable.id) {
        const remainingOnPrev = await tx.order.count({
          where: {
            tableId: previousTableId,
            status: { notIn: [OrderStatus.COMPLETED, OrderStatus.CANCELLED, OrderStatus.VOIDED] },
          },
        });
        if (remainingOnPrev === 0) {
          await tx.table.update({
            where: { id: previousTableId },
            data: { status: TableStatus.AVAILABLE },
          });
        }
      }

      return nextOrder;
    });

    await this.auditService.log({
      businessId: order.businessId,
      outletId: order.outletId,
      actorUserId: actor.id,
      action: 'order.table_transferred',
      targetType: 'Order',
      targetId: order.id,
      status: 'SUCCESS',
      metadata: { fromTableId: previousTableId, toTableId: toTable.id },
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    return updated;
  }

  async toggleHoldOrder(orderId: string, hold: boolean, actor: AuthenticatedUser) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    await this.tenantAuth.assertCanAccessOutlet(actor, order.outletId);

    return this.prisma.order.update({
      where: { id: order.id },
      data: {
        isHeld: hold,
        heldAt: hold ? new Date() : null,
      },
      include: { items: true },
    });
  }

  async syncOfflineOrders(
    outletId: string,
    dto: SyncOfflineOrdersDto,
    actor: AuthenticatedUser,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.prisma.outlet.findUnique({ where: { id: outletId } });
    if (!outlet) throw new NotFoundException('Outlet not found');

    const results: Array<{
      clientTempId: string;
      idempotencyKey: string;
      status: 'SYNCED' | 'DEDUPLICATED';
      orderId: string;
      orderNumber: string;
    }> = [];

    for (const entry of dto.entries) {
      const existing = await this.prisma.idempotencyRecord.findUnique({
        where: { outletId_key: { outletId, key: entry.idempotencyKey } },
      });

      if (existing) {
        const cached = existing.responseBody as { orderId: string; orderNumber: string };
        results.push({
          clientTempId: entry.clientTempId,
          idempotencyKey: entry.idempotencyKey,
          status: 'DEDUPLICATED',
          orderId: cached.orderId,
          orderNumber: cached.orderNumber,
        });
        continue;
      }

      const menuItems = await this.prisma.menuItem.findMany({
        where: { id: { in: entry.items.map((i) => i.menuItemId) }, businessId: outlet.businessId },
        include: { variants: true },
      });
      const menuMap = new Map(menuItems.map((m) => [m.id, m]));

      let subtotal = new Prisma.Decimal(0);
      const resolvedItems = entry.items.map((i) => {
        const menu = menuMap.get(i.menuItemId);
        if (!menu) throw new BadRequestException(`Offline item ${i.menuItemId} not found`);
        const variant = i.variantId ? menu.variants.find((v) => v.id === i.variantId) : undefined;
        const unitPrice = variant ? variant.price : menu.basePrice;
        const lineTotal = unitPrice.mul(i.quantity).toDecimalPlaces(2);
        subtotal = subtotal.add(lineTotal);
        return { menu, variant, unitPrice, lineTotal, quantity: i.quantity, notes: i.notes ?? null };
      });

      const paid = entry.paidAmount ? new Prisma.Decimal(entry.paidAmount) : new Prisma.Decimal(0);
      const isSettled = paid.gte(subtotal) && subtotal.gt(0);
      const orderNumber = `OFF-${Date.now().toString().slice(-6)}`;
      const requestHash = createHash('sha256').update(JSON.stringify(entry)).digest('hex');

      const created = await this.prisma.$transaction(async (tx) => {
        const order = await tx.order.create({
          data: {
            businessId: outlet.businessId,
            outletId,
            orderNumber,
            orderType: entry.orderType,
            status: isSettled ? OrderStatus.COMPLETED : OrderStatus.CONFIRMED,
            tableId: entry.tableId ?? null,
            guestName: entry.guestName ?? null,
            guestPhone: entry.guestPhone ?? null,
            subtotal,
            totalAmount: subtotal,
            paidAmount: paid,
            balanceDue: Prisma.Decimal.max(new Prisma.Decimal(0), subtotal.sub(paid)),
            confirmedAt: new Date(),
            completedAt: isSettled ? new Date() : null,
            createdById: actor.id,
            items: {
              create: resolvedItems.map((ri) => ({
                menuItemId: ri.menu.id,
                variantId: ri.variant?.id ?? null,
                categoryId: ri.menu.categoryId,
                name: ri.menu.name,
                variantName: ri.variant?.name ?? null,
                unitPrice: ri.unitPrice,
                quantity: ri.quantity,
                lineTotal: ri.lineTotal,
                notes: ri.notes,
                status: OrderItemStatus.PENDING,
              })),
            },
          },
        });

        if (isSettled) {
          await tx.payment.create({
            data: {
              outletId,
              orderId: order.id,
              paymentMethod: entry.paymentMethod ?? PaymentMethod.CASH,
              status: PaymentStatus.COMPLETED,
              amount: paid,
              processedById: actor.id,
              notes: `Offline sync (${entry.clientTempId})`,
            },
          });
        }

        await tx.idempotencyRecord.create({
          data: {
            key: entry.idempotencyKey,
            outletId,
            endpoint: 'POST /orders/sync-offline',
            requestHash,
            statusCode: 201,
            responseBody: { orderId: order.id, orderNumber: order.orderNumber },
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          },
        });

        return order;
      });

      results.push({
        clientTempId: entry.clientTempId,
        idempotencyKey: entry.idempotencyKey,
        status: 'SYNCED',
        orderId: created.id,
        orderNumber: created.orderNumber,
      });
    }

    return { syncedCount: results.length, results };
  }
}
