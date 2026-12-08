import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type {
  CreateReceiptTemplateDto,
  UpdateReceiptTemplateDto,
} from '../dto/receipt-template.dto.js';
import {
  type ReceiptInvoiceInput,
  type ReceiptTemplateInput,
  type RenderedReceiptPayload,
  renderReceiptPayload,
} from '../utils/receipt-renderer.util.js';

@Injectable()
export class ReceiptTemplateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  async listTemplates(outletId: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true },
    });
    if (!outlet) {
      throw new NotFoundException(`Outlet ${outletId} not found`);
    }

    return this.prisma.receiptTemplate.findMany({
      where: { outletId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
  }

  async createTemplate(
    outletId: string,
    dto: CreateReceiptTemplateDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true, businessId: true },
    });
    if (!outlet) {
      throw new NotFoundException(`Outlet ${outletId} not found`);
    }

    const created = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.receiptTemplate.updateMany({
          where: { outletId, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.receiptTemplate.create({
        data: {
          outletId,
          templateName: dto.templateName.trim(),
          headerLine1: dto.headerLine1 ?? null,
          headerLine2: dto.headerLine2 ?? null,
          headerLine3: dto.headerLine3 ?? null,
          footerLine1: dto.footerLine1 ?? null,
          footerLine2: dto.footerLine2 ?? null,
          showGstin: dto.showGstin ?? true,
          showLoyaltyBalance: dto.showLoyaltyBalance ?? false,
          showFeedbackQr: dto.showFeedbackQr ?? false,
          showOrderNumber: dto.showOrderNumber ?? true,
          logoUrl: dto.logoUrl ?? null,
          thermoPrinterWidth: dto.thermoPrinterWidth ?? 80,
          isDefault: dto.isDefault ?? false,
        },
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'settings.receipt_template.created',
      targetType: 'RECEIPT_TEMPLATE',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: { templateName: created.templateName, isDefault: created.isDefault },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return created;
  }

  async updateTemplate(
    outletId: string,
    id: string,
    dto: UpdateReceiptTemplateDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const existing = await this.prisma.receiptTemplate.findFirst({
      where: { id, outletId },
      include: { outlet: { select: { businessId: true } } },
    });
    if (!existing) {
      throw new NotFoundException(`ReceiptTemplate ${id} not found in outlet`);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault === true) {
        await tx.receiptTemplate.updateMany({
          where: { outletId, isDefault: true, id: { not: id } },
          data: { isDefault: false },
        });
      }

      return tx.receiptTemplate.update({
        where: { id },
        data: {
          ...(dto.templateName !== undefined && { templateName: dto.templateName.trim() }),
          ...(dto.headerLine1 !== undefined && { headerLine1: dto.headerLine1 }),
          ...(dto.headerLine2 !== undefined && { headerLine2: dto.headerLine2 }),
          ...(dto.headerLine3 !== undefined && { headerLine3: dto.headerLine3 }),
          ...(dto.footerLine1 !== undefined && { footerLine1: dto.footerLine1 }),
          ...(dto.footerLine2 !== undefined && { footerLine2: dto.footerLine2 }),
          ...(dto.showGstin !== undefined && { showGstin: dto.showGstin }),
          ...(dto.showLoyaltyBalance !== undefined && {
            showLoyaltyBalance: dto.showLoyaltyBalance,
          }),
          ...(dto.showFeedbackQr !== undefined && { showFeedbackQr: dto.showFeedbackQr }),
          ...(dto.showOrderNumber !== undefined && { showOrderNumber: dto.showOrderNumber }),
          ...(dto.logoUrl !== undefined && { logoUrl: dto.logoUrl }),
          ...(dto.thermoPrinterWidth !== undefined && {
            thermoPrinterWidth: dto.thermoPrinterWidth,
          }),
          ...(dto.isDefault !== undefined && { isDefault: dto.isDefault }),
        },
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.outlet.businessId,
      outletId,
      action: 'settings.receipt_template.updated',
      targetType: 'RECEIPT_TEMPLATE',
      targetId: id,
      status: 'SUCCESS',
      metadata: { templateName: updated.templateName, isDefault: updated.isDefault },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return updated;
  }

  async deleteTemplate(
    outletId: string,
    id: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const existing = await this.prisma.receiptTemplate.findFirst({
      where: { id, outletId },
      include: { outlet: { select: { businessId: true } } },
    });
    if (!existing) {
      throw new NotFoundException(`ReceiptTemplate ${id} not found in outlet`);
    }

    await this.prisma.receiptTemplate.delete({ where: { id } });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.outlet.businessId,
      outletId,
      action: 'settings.receipt_template.deleted',
      targetType: 'RECEIPT_TEMPLATE',
      targetId: id,
      status: 'SUCCESS',
      metadata: { templateName: existing.templateName },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return { deleted: true, id };
  }

  renderInvoiceReceipt(
    invoice: ReceiptInvoiceInput,
    template?: ReceiptTemplateInput | null,
    options?: { loyaltyBalance?: string | null; feedbackBaseUrl?: string },
  ): RenderedReceiptPayload {
    return renderReceiptPayload(invoice, template, options);
  }
}
