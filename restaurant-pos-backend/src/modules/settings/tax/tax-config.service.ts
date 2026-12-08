import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { Prisma, type TaxConfiguration } from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type {
  CreateTaxConfigDto,
  ListTaxConfigQueryDto,
  UpdateTaxConfigDto,
} from '../dto/tax-config.dto.js';
import type { TaxConfigurationView } from '../interfaces/settings.interface.js';

const ZERO = new Prisma.Decimal('0.00');
const HUNDRED = new Prisma.Decimal('100.00');

export function toTaxConfigView(row: TaxConfiguration): TaxConfigurationView {
  return {
    id: row.id,
    businessId: row.businessId,
    taxLabel: row.taxLabel,
    rate: formatDecimalMoney(row.rate),
    applicableTo: row.applicableTo,
    isCompound: row.isCompound,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function parseTaxRate(raw: string): Prisma.Decimal {
  const val = new Prisma.Decimal(raw);
  if (val.lt(ZERO) || val.gt(HUNDRED)) {
    throw new BadRequestException('Tax rate must be between 0 and 100');
  }
  return val.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

@Injectable()
export class TaxConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  async listTaxConfigs(
    businessId: string,
    query: ListTaxConfigQueryDto,
    actor: AuthenticatedUser,
  ): Promise<TaxConfigurationView[]> {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { id: true },
    });
    if (!business) {
      throw new NotFoundException(`Business ${businessId} not found`);
    }

    const rows = await this.prisma.taxConfiguration.findMany({
      where: {
        businessId,
        ...(query.applicableTo !== undefined && { applicableTo: query.applicableTo }),
        ...(query.isActive !== undefined && { isActive: query.isActive }),
      },
      orderBy: [{ createdAt: 'asc' }],
    });

    return rows.map(toTaxConfigView);
  }

  async createTaxConfig(
    businessId: string,
    dto: CreateTaxConfigDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<TaxConfigurationView> {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { id: true },
    });
    if (!business) {
      throw new NotFoundException(`Business ${businessId} not found`);
    }

    const rate = parseTaxRate(dto.rate);
    const created = await this.prisma.taxConfiguration.create({
      data: {
        businessId,
        taxLabel: dto.taxLabel.trim(),
        rate,
        applicableTo: (dto.applicableTo ?? 'ALL').toUpperCase(),
        isCompound: dto.isCompound ?? false,
        isActive: dto.isActive ?? true,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId,
      action: 'settings.tax.created',
      targetType: 'TAX_CONFIGURATION',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: {
        taxLabel: created.taxLabel,
        rate: formatDecimalMoney(created.rate),
        applicableTo: created.applicableTo,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toTaxConfigView(created);
  }

  async updateTaxConfig(
    businessId: string,
    id: string,
    dto: UpdateTaxConfigDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<TaxConfigurationView> {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const existing = await this.prisma.taxConfiguration.findFirst({
      where: { id, businessId },
    });
    if (!existing) {
      throw new NotFoundException(`TaxConfiguration ${id} not found in business`);
    }

    const rate = dto.rate !== undefined ? parseTaxRate(dto.rate) : undefined;
    const updated = await this.prisma.taxConfiguration.update({
      where: { id },
      data: {
        ...(dto.taxLabel !== undefined && { taxLabel: dto.taxLabel.trim() }),
        ...(rate !== undefined && { rate }),
        ...(dto.applicableTo !== undefined && { applicableTo: dto.applicableTo.toUpperCase() }),
        ...(dto.isCompound !== undefined && { isCompound: dto.isCompound }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId,
      action: 'settings.tax.updated',
      targetType: 'TAX_CONFIGURATION',
      targetId: id,
      status: 'SUCCESS',
      metadata: {
        taxLabel: updated.taxLabel,
        rate: formatDecimalMoney(updated.rate),
        isActive: updated.isActive,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toTaxConfigView(updated);
  }

  async deleteTaxConfig(
    businessId: string,
    id: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const existing = await this.prisma.taxConfiguration.findFirst({
      where: { id, businessId },
    });
    if (!existing) {
      throw new NotFoundException(`TaxConfiguration ${id} not found in business`);
    }

    await this.prisma.taxConfiguration.delete({ where: { id } });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId,
      action: 'settings.tax.deleted',
      targetType: 'TAX_CONFIGURATION',
      targetId: id,
      status: 'SUCCESS',
      metadata: { taxLabel: existing.taxLabel },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return { deleted: true, id };
  }
}
