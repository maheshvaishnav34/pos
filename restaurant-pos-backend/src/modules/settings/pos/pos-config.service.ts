import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  OrderRoundingMethod,
  OrderType,
  type PosConfiguration,
  Prisma,
  TaxMode,
} from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type { UpdatePosConfigDto } from '../dto/pos-config.dto.js';
import type { PosConfigurationView } from '../interfaces/settings.interface.js';

const ZERO = new Prisma.Decimal('0.00');
const HUNDRED = new Prisma.Decimal('100.00');

export function toPosConfigView(row: PosConfiguration): PosConfigurationView {
  return {
    id: row.id,
    outletId: row.outletId,
    defaultOrderType: row.defaultOrderType,
    autoConfirmOrders: row.autoConfirmOrders,
    autoSendKot: row.autoSendKot,
    kotPrintEnabled: row.kotPrintEnabled,
    receiptPrintEnabled: row.receiptPrintEnabled,
    discountLimit: formatDecimalMoney(row.discountLimit),
    voidRequiresManagerPin: row.voidRequiresManagerPin,
    taxMode: row.taxMode,
    serviceChargePercent: formatDecimalMoney(row.serviceChargePercent),
    roundingMethod: row.roundingMethod,
    orderNumberPrefix: row.orderNumberPrefix,
    invoiceNumberPrefix: row.invoiceNumberPrefix,
    currency: row.currency,
    locale: row.locale,
    preferences: row.preferences,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function assertPercentInRange(raw: string, fieldName: string): Prisma.Decimal {
  const val = new Prisma.Decimal(raw);
  if (val.lt(ZERO) || val.gt(HUNDRED)) {
    throw new BadRequestException(`${fieldName} must be between 0 and 100`);
  }
  return val.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

@Injectable()
export class PosConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  private async ensurePosConfig(outletId: string) {
    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: {
        id: true,
        businessId: true,
        business: {
          select: { settings: { select: { defaultCurrency: true } } },
        },
        posConfiguration: true,
      },
    });
    if (!outlet) {
      throw new NotFoundException(`Outlet ${outletId} not found`);
    }

    if (outlet.posConfiguration) {
      return { businessId: outlet.businessId, config: outlet.posConfiguration };
    }

    const created = await this.prisma.posConfiguration.create({
      data: {
        outletId,
        defaultOrderType: OrderType.DINE_IN,
        autoConfirmOrders: false,
        autoSendKot: false,
        kotPrintEnabled: true,
        receiptPrintEnabled: true,
        discountLimit: new Prisma.Decimal('10.00'),
        voidRequiresManagerPin: true,
        taxMode: TaxMode.EXCLUSIVE,
        serviceChargePercent: new Prisma.Decimal('0.00'),
        roundingMethod: OrderRoundingMethod.NONE,
        orderNumberPrefix: 'ORD',
        invoiceNumberPrefix: 'INV',
        currency: outlet.business.settings?.defaultCurrency ?? 'INR',
        locale: 'en-IN',
      },
    });

    return { businessId: outlet.businessId, config: created };
  }

  async getPosConfig(outletId: string, actor: AuthenticatedUser): Promise<PosConfigurationView> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { config } = await this.ensurePosConfig(outletId);
    return toPosConfigView(config);
  }

  async updatePosConfig(
    outletId: string,
    dto: UpdatePosConfigDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<PosConfigurationView> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { businessId } = await this.ensurePosConfig(outletId);

    const discountLimit =
      dto.discountLimit !== undefined
        ? assertPercentInRange(dto.discountLimit, 'discountLimit')
        : undefined;
    const serviceChargePercent =
      dto.serviceChargePercent !== undefined
        ? assertPercentInRange(dto.serviceChargePercent, 'serviceChargePercent')
        : undefined;

    const updated = await this.prisma.posConfiguration.update({
      where: { outletId },
      data: {
        ...(dto.defaultOrderType !== undefined && { defaultOrderType: dto.defaultOrderType }),
        ...(dto.autoConfirmOrders !== undefined && { autoConfirmOrders: dto.autoConfirmOrders }),
        ...(dto.autoSendKot !== undefined && { autoSendKot: dto.autoSendKot }),
        ...(dto.kotPrintEnabled !== undefined && { kotPrintEnabled: dto.kotPrintEnabled }),
        ...(dto.receiptPrintEnabled !== undefined && {
          receiptPrintEnabled: dto.receiptPrintEnabled,
        }),
        ...(discountLimit !== undefined && { discountLimit }),
        ...(dto.voidRequiresManagerPin !== undefined && {
          voidRequiresManagerPin: dto.voidRequiresManagerPin,
        }),
        ...(dto.taxMode !== undefined && { taxMode: dto.taxMode }),
        ...(serviceChargePercent !== undefined && { serviceChargePercent }),
        ...(dto.roundingMethod !== undefined && { roundingMethod: dto.roundingMethod }),
        ...(dto.orderNumberPrefix !== undefined && {
          orderNumberPrefix: dto.orderNumberPrefix.trim().toUpperCase(),
        }),
        ...(dto.invoiceNumberPrefix !== undefined && {
          invoiceNumberPrefix: dto.invoiceNumberPrefix.trim().toUpperCase(),
        }),
        ...(dto.currency !== undefined && { currency: dto.currency.trim().toUpperCase() }),
        ...(dto.locale !== undefined && { locale: dto.locale.trim() }),
        ...(dto.preferences !== undefined && {
          preferences:
            dto.preferences === null ? Prisma.DbNull : (dto.preferences as Prisma.InputJsonValue),
        }),
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId,
      outletId,
      action: 'settings.pos.updated',
      targetType: 'POS_CONFIGURATION',
      targetId: updated.id,
      status: 'SUCCESS',
      metadata: {
        taxMode: updated.taxMode,
        discountLimit: formatDecimalMoney(updated.discountLimit),
        roundingMethod: updated.roundingMethod,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toPosConfigView(updated);
  }
}
