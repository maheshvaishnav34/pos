import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import {
  MenuRecordStatus,
  OrderItemStatus,
  OrderStatus,
  OrderType,
  Prisma,
  TableStatus,
} from '../../generated/prisma/client.js';
import { TenantAuthorizationService } from '../authorization/tenant-authorization.service.js';
import type { CreateQrOrderDto } from './dto/qr-ordering.dto.js';

@Injectable()
export class QrOrderingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  private async resolveOutletAndTable(outletCode: string, tableCode: string) {
    const outlet = await this.prisma.outlet.findFirst({
      where: { code: outletCode, isActive: true },
      include: { posConfiguration: true, business: true },
    });
    if (!outlet) throw new NotFoundException('Outlet not found or inactive');

    const table = await this.prisma.table.findFirst({
      where: { outletId: outlet.id, tableNumber: tableCode, isActive: true },
      include: { section: true },
    });
    if (!table) throw new NotFoundException('Table not found or inactive');

    return { outlet, table };
  }

  async getPublicQrMenu(outletCode: string, tableCode: string) {
    const { outlet, table } = await this.resolveOutletAndTable(outletCode, tableCode);

    const [categories, items] = await Promise.all([
      this.prisma.menuCategory.findMany({
        where: { businessId: outlet.businessId, status: MenuRecordStatus.ACTIVE },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.menuItem.findMany({
        where: { businessId: outlet.businessId, status: MenuRecordStatus.ACTIVE },
        include: {
          variants: { where: { status: MenuRecordStatus.ACTIVE, isAvailable: true } },
          modifierLinks: {
            include: {
              modifierGroup: {
                include: { options: { where: { status: MenuRecordStatus.ACTIVE } } },
              },
            },
          },
          availabilities: { where: { outletId: outlet.id } },
        },
        orderBy: { sortOrder: 'asc' },
      }),
    ]);

    return {
      outlet: {
        id: outlet.id,
        name: outlet.name,
        code: outlet.code,
        businessName: outlet.business.name,
        currency: outlet.posConfiguration?.currency ?? 'INR',
        taxMode: outlet.posConfiguration?.taxMode ?? 'EXCLUSIVE',
      },
      table: {
        id: table.id,
        tableNumber: table.tableNumber,
        sectionName: table.section?.name ?? null,
        capacity: table.capacity,
      },
      categories,
      items: items.filter((item) => {
        const av = item.availabilities[0];
        return !av || av.isManuallyEnabled;
      }),
    };
  }

  async createPublicQrOrder(outletCode: string, tableCode: string, dto: CreateQrOrderDto) {
    const { outlet, table } = await this.resolveOutletAndTable(outletCode, tableCode);

    const fallbackCreator = await this.prisma.userOutletAccess.findFirst({
      where: { outletId: outlet.id },
      select: { userId: true },
    });
    const anyBusinessUser =
      fallbackCreator ??
      (await this.prisma.businessUser.findFirst({
        where: { businessId: outlet.businessId },
        select: { userId: true },
      }));

    if (!anyBusinessUser) {
      throw new BadRequestException('No staff account configured for outlet QR ordering');
    }

    const menuItemIds = dto.items.map((i) => i.menuItemId);
    const dbItems = await this.prisma.menuItem.findMany({
      where: { id: { in: menuItemIds }, businessId: outlet.businessId },
      include: { variants: true },
    });
    const itemMap = new Map(dbItems.map((m) => [m.id, m]));

    let subtotal = new Prisma.Decimal('0.00');
    const resolvedItems = dto.items.map((input) => {
      const menuItem = itemMap.get(input.menuItemId);
      if (!menuItem) {
        throw new BadRequestException(`Menu item ${input.menuItemId} not found`);
      }
      const variant = input.variantId
        ? menuItem.variants.find((v) => v.id === input.variantId)
        : undefined;
      const unitPrice = variant ? variant.price : menuItem.basePrice;
      const lineTotal = unitPrice.mul(input.quantity).toDecimalPlaces(2);
      subtotal = subtotal.add(lineTotal);
      return {
        menuItem,
        variant,
        quantity: input.quantity,
        unitPrice,
        lineTotal,
        notes: input.notes ?? null,
      };
    });

    const prefix = outlet.posConfiguration?.orderNumberPrefix ?? 'QR';
    const orderNumber = `${prefix}-${Date.now().toString().slice(-6)}`;
    const autoConfirm = outlet.posConfiguration?.autoConfirmOrders ?? false;

    const created = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          businessId: outlet.businessId,
          outletId: outlet.id,
          orderNumber,
          orderType: OrderType.QR_ORDER,
          status: autoConfirm ? OrderStatus.CONFIRMED : OrderStatus.DRAFT,
          taxMode: outlet.posConfiguration?.taxMode ?? 'EXCLUSIVE',
          tableId: table.id,
          sectionId: table.sectionId,
          guestName: dto.guestName?.trim() || 'QR Guest',
          guestPhone: dto.guestPhone?.trim() || null,
          subtotal,
          totalAmount: subtotal,
          balanceDue: subtotal,
          netOrderValue: subtotal,
          notes: dto.notes?.trim() || null,
          confirmedAt: autoConfirm ? new Date() : null,
          createdById: anyBusinessUser.userId,
          items: {
            create: resolvedItems.map((ri) => ({
              menuItemId: ri.menuItem.id,
              variantId: ri.variant?.id ?? null,
              categoryId: ri.menuItem.categoryId,
              name: ri.menuItem.name,
              variantName: ri.variant?.name ?? null,
              unitPrice: ri.unitPrice,
              quantity: ri.quantity,
              lineTotal: ri.lineTotal,
              notes: ri.notes,
              status: OrderItemStatus.PENDING,
            })),
          },
        },
        include: { items: true },
      });

      if (table.status === TableStatus.AVAILABLE) {
        await tx.table.update({
          where: { id: table.id },
          data: { status: TableStatus.OCCUPIED },
        });
      }

      return order;
    });

    this.eventEmitter.emit('order.status_changed', {
      orderId: created.id,
      outletId: outlet.id,
      status: created.status,
    });

    return {
      orderId: created.id,
      orderNumber: created.orderNumber,
      status: created.status,
      totalAmount: created.totalAmount,
      tableNumber: table.tableNumber,
      items: created.items,
    };
  }

  async getPublicOrderStatus(orderNumber: string) {
    const order = await this.prisma.order.findFirst({
      where: { orderNumber },
      include: {
        items: true,
        kots: { select: { id: true, kotNumber: true, status: true, updatedAt: true } },
        outlet: { select: { name: true, code: true } },
        table: { select: { tableNumber: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  async getPublicDigitalReceipt(invoiceId: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: {
        outlet: {
          include: {
            receiptTemplates: { where: { isDefault: true }, take: 1 },
            business: { select: { name: true, taxRegistrationNumber: true } },
          },
        },
        order: {
          include: {
            items: true,
            payments: true,
            taxLines: true,
          },
        },
      },
    });
    if (!invoice) throw new NotFoundException('Receipt not found');

    return {
      invoiceNumber: invoice.invoiceNumber,
      issuedAt: invoice.issuedAt,
      status: invoice.status,
      subtotal: invoice.subtotal,
      discountAmount: invoice.discountAmount,
      taxAmount: invoice.taxAmount,
      serviceCharge: invoice.serviceCharge,
      totalAmount: invoice.totalAmount,
      paidAmount: invoice.paidAmount,
      outlet: {
        name: invoice.outlet.name,
        gstin: invoice.outlet.gstin ?? invoice.outlet.business.taxRegistrationNumber,
        address: invoice.outlet.address,
        phone: invoice.outlet.phone,
        template: invoice.outlet.receiptTemplates[0] ?? null,
      },
      items: invoice.order.items,
      taxLines: invoice.order.taxLines,
      payments: invoice.order.payments.map((p) => ({
        method: p.paymentMethod,
        amount: p.amount,
        status: p.status,
      })),
    };
  }

  async getTableQrPayload(outletId: string, tableId: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const [outlet, table] = await Promise.all([
      this.prisma.outlet.findUnique({ where: { id: outletId } }),
      this.prisma.table.findFirst({ where: { id: tableId, outletId } }),
    ]);
    if (!outlet || !table) throw new NotFoundException('Outlet or table not found');

    const frontendUrl = process.env.FRONTEND_URL ?? 'http://localhost:3001';
    return {
      outletCode: outlet.code,
      tableNumber: table.tableNumber,
      qrPath: `/qr/${encodeURIComponent(outlet.code)}/${encodeURIComponent(table.tableNumber)}`,
      qrUrl: `${frontendUrl}/qr/${encodeURIComponent(outlet.code)}/${encodeURIComponent(table.tableNumber)}`,
    };
  }
}
