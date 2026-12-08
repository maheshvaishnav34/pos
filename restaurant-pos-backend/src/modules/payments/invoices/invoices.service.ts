import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  InvoiceStatus,
  OrderItemStatus,
  OrderStatus,
  Prisma,
} from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import {
  renderReceiptPayload,
  type RenderedReceiptPayload,
} from '../../settings/utils/receipt-renderer.util.js';
import type {
  CancelInvoiceDto,
  IssueInvoiceDto,
  ListInvoicesQueryDto,
} from '../dto/invoice-operations.dto.js';
import { type InvoiceResponseDto, toInvoiceResponse } from '../dto/payment-response.dto.js';
import type {
  InvoiceItemLineSnapshot,
  InvoiceTaxLineSnapshot,
  PaginatedInvoicesResult,
} from '../interfaces/invoice.interface.js';
import {
  MONEY_ZERO,
  buildDateRangeFilter,
  buildPaginationMeta,
  resolvePagination,
} from '../utils/payment-query.util.js';

const invoiceDetailInclude = {
  order: { select: { orderNumber: true } },
  outlet: { select: { id: true, name: true, address: true, phone: true, gstin: true } },
  payments: { orderBy: [{ processedAt: 'asc' }] },
} satisfies Prisma.InvoiceInclude;

@Injectable()
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  private async generateNextInvoiceNumber(
    tx: Prisma.TransactionClient,
    outletId: string,
    issuedAt: Date,
  ): Promise<string> {
    let prefix = 'INV';
    const txWithConfig: Partial<typeof tx> = tx;
    if (typeof txWithConfig.posConfiguration?.findUnique === 'function') {
      const posConfig = await txWithConfig.posConfiguration.findUnique({
        where: { outletId },
        select: { invoiceNumberPrefix: true },
      });
      if (posConfig?.invoiceNumberPrefix) {
        prefix = posConfig.invoiceNumberPrefix.trim().toUpperCase();
      }
    }

    const seq = await tx.outletInvoiceSequence.upsert({
      where: { outletId },
      create: { outletId, lastInvoiceSeq: 1 },
      update: { lastInvoiceSeq: { increment: 1 } },
      select: { lastInvoiceSeq: true },
    });
    const year = issuedAt.getUTCFullYear();
    return `${prefix}-${year}-${String(seq.lastInvoiceSeq).padStart(4, '0')}`;
  }

  async issueInvoice(
    orderId: string,
    dto: IssueInvoiceDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<InvoiceResponseDto> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        outlet: {
          select: {
            id: true,
            businessId: true,
          },
        },
        items: {
          where: { status: { not: OrderItemStatus.CANCELLED } },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          include: {
            modifiers: true,
          },
        },
        taxLines: {
          orderBy: [{ createdAt: 'asc' }],
        },
      },
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, order.outletId);

    // Return existing non-cancelled invoice idempotently
    const existingInvoice = await this.prisma.invoice.findFirst({
      where: {
        orderId: order.id,
        status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.DRAFT] },
      },
      include: invoiceDetailInclude,
    });
    if (existingInvoice) {
      return toInvoiceResponse(existingInvoice);
    }

    if (order.status !== OrderStatus.COMPLETED) {
      throw new ConflictException(
        `Invoice can only be generated once the order is COMPLETED (current status: ${order.status})`,
      );
    }

    const itemLines: InvoiceItemLineSnapshot[] = order.items.map((item) => ({
      orderItemId: item.id,
      menuItemId: item.menuItemId,
      name: item.name,
      variantName: item.variantName,
      sku: item.sku,
      quantity: item.quantity,
      unitPrice: formatDecimalMoney(item.unitPrice),
      taxRate: formatDecimalMoney(item.taxRate),
      discountAmount: formatDecimalMoney(item.discountAmount),
      lineTotal: formatDecimalMoney(item.lineTotal),
      modifiers: item.modifiers.map((mod) => ({
        name: mod.name,
        quantity: mod.quantity,
        additionalPrice: formatDecimalMoney(mod.additionalPrice),
      })),
    }));

    const taxLines: InvoiceTaxLineSnapshot[] = order.taxLines.map((line) => ({
      taxLabel: line.taxLabel,
      taxRate: formatDecimalMoney(line.taxRate),
      taxableAmount: formatDecimalMoney(line.taxableAmount),
      taxAmount: formatDecimalMoney(line.taxAmount),
    }));

    const issuedAt = new Date();

    const createdInvoice = await this.prisma.$transaction(async (tx) => {
      const invoiceNumber = await this.generateNextInvoiceNumber(tx, order.outletId, issuedAt);

      const created = await tx.invoice.create({
        data: {
          outletId: order.outletId,
          orderId: order.id,
          invoiceNumber,
          status: InvoiceStatus.ISSUED,
          subtotal: order.subtotal,
          discountAmount: order.discountAmount,
          taxAmount: order.taxAmount,
          serviceCharge: order.serviceCharge,
          roundingAmount: order.roundingAmount,
          totalAmount: order.totalAmount,
          paidAmount: order.paidAmount,
          balanceDue: order.balanceDue,
          guestName: dto.guestName ?? order.guestName ?? null,
          guestPhone: dto.guestPhone ?? order.guestPhone ?? null,
          guestGstin: dto.guestGstin ?? null,
          taxLines: taxLines as unknown as Prisma.InputJsonValue,
          itemLines: itemLines as unknown as Prisma.InputJsonValue,
          issuedAt,
          createdById: actor.id,
        },
      });

      await tx.payment.updateMany({
        where: { orderId: order.id, invoiceId: null },
        data: { invoiceId: created.id },
      });

      return tx.invoice.findUniqueOrThrow({
        where: { id: created.id },
        include: invoiceDetailInclude,
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: order.outlet.businessId,
      outletId: order.outletId,
      action: 'invoice.issued',
      targetType: 'INVOICE',
      targetId: createdInvoice.id,
      status: 'SUCCESS',
      metadata: {
        invoiceNumber: createdInvoice.invoiceNumber,
        orderId: order.id,
        orderNumber: order.orderNumber,
        totalAmount: formatDecimalMoney(createdInvoice.totalAmount),
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toInvoiceResponse(createdInvoice);
  }

  async getInvoiceById(invoiceId: string, actor: AuthenticatedUser): Promise<InvoiceResponseDto> {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: invoiceDetailInclude,
    });
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, invoice.outletId);

    return toInvoiceResponse(invoice);
  }

  async getReceiptPayload(
    invoiceId: string,
    actor: AuthenticatedUser,
  ): Promise<RenderedReceiptPayload> {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: invoiceDetailInclude,
    });
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, invoice.outletId);

    const prismaWithTemplates: Partial<typeof this.prisma> = this.prisma;
    const template =
      typeof prismaWithTemplates.receiptTemplate?.findFirst === 'function'
        ? await prismaWithTemplates.receiptTemplate.findFirst({
            where: { outletId: invoice.outletId },
            orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
          })
        : null;

    return renderReceiptPayload(toInvoiceResponse(invoice), template);
  }

  async recordPrint(
    invoiceId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<InvoiceResponseDto> {
    const existing = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: { outlet: { select: { businessId: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Invoice not found');
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    const updated = await this.prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        printCount: { increment: 1 },
        lastPrintedAt: new Date(),
      },
      include: invoiceDetailInclude,
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.outlet.businessId,
      outletId: existing.outletId,
      action: 'invoice.printed',
      targetType: 'INVOICE',
      targetId: updated.id,
      status: 'SUCCESS',
      metadata: {
        invoiceNumber: updated.invoiceNumber,
        printCount: updated.printCount,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toInvoiceResponse(updated);
  }

  async cancelInvoice(
    invoiceId: string,
    dto: CancelInvoiceDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<InvoiceResponseDto> {
    const existing = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: {
        outlet: { select: { businessId: true } },
        order: { select: { paidAmount: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException('Invoice not found');
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    if (existing.status === InvoiceStatus.CANCELLED) {
      throw new ConflictException('Invoice is already cancelled');
    }

    const wasPaid =
      new Prisma.Decimal(existing.paidAmount).gt(MONEY_ZERO) ||
      new Prisma.Decimal(existing.order.paidAmount).gt(MONEY_ZERO);

    const creditNoteReference = wasPaid ? `CN-${existing.invoiceNumber}` : null;

    const updated = await this.prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        status: InvoiceStatus.CANCELLED,
        cancelledAt: new Date(),
        cancelReason: dto.reason,
        cancelledById: actor.id,
        creditNoteReference,
      },
      include: invoiceDetailInclude,
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.outlet.businessId,
      outletId: existing.outletId,
      action: 'invoice.cancelled',
      targetType: 'INVOICE',
      targetId: updated.id,
      status: 'SUCCESS',
      metadata: {
        invoiceNumber: updated.invoiceNumber,
        reason: dto.reason,
        creditNoteReference,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toInvoiceResponse(updated);
  }

  async listOutletInvoices(
    outletId: string,
    query: ListInvoicesQueryDto,
    actor: AuthenticatedUser,
  ): Promise<PaginatedInvoicesResult> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true },
    });
    if (!outlet) {
      throw new NotFoundException('Outlet not found');
    }

    const { page, limit, skip } = resolvePagination(query);
    const issuedAtFilter = buildDateRangeFilter(query);

    const where: Prisma.InvoiceWhereInput = {
      outletId,
      ...(query.status ? { status: query.status } : {}),
      ...(issuedAtFilter ? { issuedAt: issuedAtFilter } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        include: {
          order: { select: { orderNumber: true } },
        },
        orderBy: [{ issuedAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.invoice.count({ where }),
    ]);

    return {
      items: items.map(toInvoiceResponse),
      meta: buildPaginationMeta(page, limit, total),
    };
  }
}
