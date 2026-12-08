import { randomBytes } from 'node:crypto';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { ConsentChannel, CustomerStatus, Prisma } from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type {
  CreateCustomerDto,
  ListCustomersQueryDto,
  UpdateCustomerConsentsDto,
  UpdateCustomerDto,
} from '../dto/customer.dto.js';
import type { ConsentSummaryMap, CustomerProfileView } from '../interfaces/crm.interface.js';

const ALL_CONSENT_CHANNELS: ConsentChannel[] = [
  ConsentChannel.SMS,
  ConsentChannel.EMAIL,
  ConsentChannel.WHATSAPP,
  ConsentChannel.PUSH,
  ConsentChannel.MARKETING,
];

function generateReferralCode(): string {
  return `REF-${randomBytes(4).toString('hex').toUpperCase()}`;
}

export function buildConsentSummary(
  consents: Array<{
    channel: ConsentChannel;
    isGranted: boolean;
  }>,
): ConsentSummaryMap {
  const summary: ConsentSummaryMap = {
    SMS: false,
    EMAIL: false,
    WHATSAPP: false,
    PUSH: false,
    MARKETING: false,
  };
  for (const channel of ALL_CONSENT_CHANNELS) {
    const match = consents.find((c) => c.channel === channel);
    summary[channel] = match ? match.isGranted : false;
  }
  return summary;
}

export function toCustomerProfileView(customer: {
  id: string;
  businessId: string;
  name: string;
  phone: string;
  email: string | null;
  dateOfBirth: Date | null;
  anniversary: Date | null;
  status: CustomerStatus;
  loyaltyPoints: Prisma.Decimal;
  loyaltyTier: string | null;
  totalVisits: number;
  totalSpend: Prisma.Decimal;
  lastVisitAt: Date | null;
  firstVisitAt: Date | null;
  referredById: string | null;
  referralCode: string;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  consents?: Array<{
    channel: ConsentChannel;
    isGranted: boolean;
    grantedAt: Date | null;
    revokedAt: Date | null;
    consentSource: string | null;
  }>;
}): CustomerProfileView {
  const consents = customer.consents ?? [];
  return {
    id: customer.id,
    businessId: customer.businessId,
    name: customer.name,
    phone: customer.phone,
    email: customer.email,
    dateOfBirth: customer.dateOfBirth,
    anniversary: customer.anniversary,
    status: customer.status,
    loyaltyPoints: formatDecimalMoney(customer.loyaltyPoints),
    loyaltyTier: customer.loyaltyTier,
    totalVisits: customer.totalVisits,
    totalSpend: formatDecimalMoney(customer.totalSpend),
    lastVisitAt: customer.lastVisitAt,
    firstVisitAt: customer.firstVisitAt,
    referredById: customer.referredById,
    referralCode: customer.referralCode,
    notes: customer.notes,
    channelConsents: buildConsentSummary(consents),
    consents: consents.map((c) => ({
      channel: c.channel,
      isGranted: c.isGranted,
      grantedAt: c.grantedAt,
      revokedAt: c.revokedAt,
      consentSource: c.consentSource,
    })),
    createdAt: customer.createdAt,
    updatedAt: customer.updatedAt,
  };
}

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  async create(
    businessId: string,
    dto: CreateCustomerDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<CustomerProfileView> {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { id: true },
    });
    if (!business) {
      throw new NotFoundException(`Business ${businessId} not found`);
    }

    const existing = await this.prisma.customer.findFirst({
      where: { businessId, phone: dto.phone },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Customer with phone '${dto.phone}' already exists in business`);
    }

    let resolvedReferrerId: string | null = null;
    if (dto.referredById) {
      const refCustomer = await this.prisma.customer.findFirst({
        where: { id: dto.referredById, businessId },
        select: { id: true },
      });
      if (!refCustomer) {
        throw new NotFoundException(`Referring customer ${dto.referredById} not found in business`);
      }
      resolvedReferrerId = refCustomer.id;
    } else if (dto.referredByCode) {
      const refCustomer = await this.prisma.customer.findFirst({
        where: { referralCode: dto.referredByCode, businessId },
        select: { id: true },
      });
      if (!refCustomer) {
        throw new NotFoundException(
          `Referring customer with code '${dto.referredByCode}' not found in business`,
        );
      }
      resolvedReferrerId = refCustomer.id;
    }

    const defaultTier = await this.prisma.loyaltyTier.findFirst({
      where: { businessId },
      orderBy: [{ isDefault: 'desc' }, { minimumPoints: 'asc' }],
      select: { name: true },
    });

    const now = new Date();
    const consentItems = dto.consents ?? [];

    const created = await this.prisma.$transaction(async (tx) => {
      const customer = await tx.customer.create({
        data: {
          businessId,
          name: dto.name,
          phone: dto.phone,
          email: dto.email ?? null,
          dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null,
          anniversary: dto.anniversary ? new Date(dto.anniversary) : null,
          status: CustomerStatus.ACTIVE,
          loyaltyPoints: new Prisma.Decimal('0.00'),
          loyaltyTier: defaultTier?.name ?? null,
          totalVisits: 0,
          totalSpend: new Prisma.Decimal('0.00'),
          referredById: resolvedReferrerId,
          referralCode: generateReferralCode(),
          notes: dto.notes ?? null,
          ...(consentItems.length > 0
            ? {
                consents: {
                  create: consentItems.map((c) => ({
                    channel: c.channel,
                    isGranted: c.isGranted,
                    grantedAt: c.isGranted ? now : null,
                    revokedAt: c.isGranted ? null : now,
                    consentSource: c.consentSource ?? 'API',
                    ipAddress: meta.ipAddress ?? null,
                  })),
                },
              }
            : {}),
        },
        include: { consents: true },
      });

      return customer;
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId,
      outletId: null,
      action: 'customer.created',
      targetType: 'CUSTOMER',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: { phone: created.phone, referralCode: created.referralCode },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toCustomerProfileView(created);
  }

  async findAll(businessId: string, query: ListCustomersQueryDto, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.CustomerWhereInput = { businessId };
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { phone: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.status) {
      where.status = query.status;
    }
    if (query.loyaltyTier) {
      where.loyaltyTier = query.loyaltyTier;
    }

    const [rows, total] = await Promise.all([
      this.prisma.customer.findMany({
        where,
        include: { consents: true },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.customer.count({ where }),
    ]);

    return {
      items: rows.map((row) => toCustomerProfileView(row)),
      total,
      page,
      limit,
    };
  }

  async exportCustomers(businessId: string, actor: AuthenticatedUser, meta: RequestMetadata) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const rows = await this.prisma.customer.findMany({
      where: {
        businessId,
        status: { not: CustomerStatus.BLACKLISTED },
      },
      include: { consents: true },
      orderBy: { createdAt: 'desc' },
    });

    // Exclude customers with active suppression (ConsentChannel.MARKETING = false)
    const exportable = rows.filter((customer) => {
      const marketingConsent = customer.consents.find(
        (c) => c.channel === ConsentChannel.MARKETING,
      );
      return marketingConsent ? marketingConsent.isGranted : true;
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId,
      outletId: null,
      action: 'customer.exported',
      targetType: 'BUSINESS',
      targetId: businessId,
      status: 'SUCCESS',
      metadata: {
        totalCount: rows.length,
        exportedCount: exportable.length,
        suppressedCount: rows.length - exportable.length,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return {
      totalMatched: rows.length,
      exportedCount: exportable.length,
      excludedCount: rows.length - exportable.length,
      items: exportable.map((c) => toCustomerProfileView(c)),
    };
  }

  async findOne(
    businessId: string,
    id: string,
    actor: AuthenticatedUser,
  ): Promise<CustomerProfileView> {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    const customer = await this.getInBusinessOrThrow(businessId, id);
    return toCustomerProfileView(customer);
  }

  async update(
    businessId: string,
    id: string,
    dto: UpdateCustomerDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<CustomerProfileView> {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    const existing = await this.getInBusinessOrThrow(businessId, id);

    if (dto.phone && dto.phone !== existing.phone) {
      const dup = await this.prisma.customer.findFirst({
        where: { businessId, phone: dto.phone, id: { not: id } },
        select: { id: true },
      });
      if (dup) {
        throw new ConflictException(`Phone '${dto.phone}' is already registered in this business`);
      }
    }

    const updated = await this.prisma.customer.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
        ...(dto.email !== undefined && { email: dto.email }),
        ...(dto.dateOfBirth !== undefined && { dateOfBirth: new Date(dto.dateOfBirth) }),
        ...(dto.anniversary !== undefined && { anniversary: new Date(dto.anniversary) }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.notes !== undefined && { notes: dto.notes }),
      },
      include: { consents: true },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId,
      outletId: null,
      action: 'customer.updated',
      targetType: 'CUSTOMER',
      targetId: id,
      status: 'SUCCESS',
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toCustomerProfileView(updated);
  }

  async updateConsents(
    customerId: string,
    dto: UpdateCustomerConsentsDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<CustomerProfileView> {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: { id: true, businessId: true },
    });
    if (!customer) {
      throw new NotFoundException(`Customer ${customerId} not found`);
    }

    this.tenantAuth.assertCanAccessBusiness(actor, customer.businessId);
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      for (const item of dto.consents) {
        await tx.customerConsent.upsert({
          where: {
            customerId_channel: { customerId, channel: item.channel },
          },
          create: {
            customerId,
            channel: item.channel,
            isGranted: item.isGranted,
            grantedAt: item.isGranted ? now : null,
            revokedAt: item.isGranted ? null : now,
            consentSource: item.consentSource ?? 'API',
            ipAddress: meta.ipAddress ?? null,
          },
          update: {
            isGranted: item.isGranted,
            ...(item.isGranted ? { grantedAt: now, revokedAt: null } : { revokedAt: now }),
            consentSource: item.consentSource ?? 'API',
            ipAddress: meta.ipAddress ?? null,
          },
        });
      }

      return tx.customer.findUnique({
        where: { id: customerId },
        include: { consents: true },
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: customer.businessId,
      outletId: null,
      action: 'customer.consents_updated',
      targetType: 'CUSTOMER',
      targetId: customerId,
      status: 'SUCCESS',
      metadata: { channels: dto.consents.map((c) => `${c.channel}:${c.isGranted}`) },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    if (!updated) {
      throw new NotFoundException(`Customer ${customerId} not found`);
    }
    return toCustomerProfileView(updated);
  }

  async getCustomerOrders(customerId: string, actor: AuthenticatedUser) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: {
        id: true,
        businessId: true,
        totalVisits: true,
        totalSpend: true,
        lastVisitAt: true,
        firstVisitAt: true,
      },
    });
    if (!customer) {
      throw new NotFoundException(`Customer ${customerId} not found`);
    }

    this.tenantAuth.assertCanAccessBusiness(actor, customer.businessId);

    const orders = await this.prisma.order.findMany({
      where: { customerId: customer.id, businessId: customer.businessId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        outletId: true,
        orderNumber: true,
        orderType: true,
        status: true,
        totalAmount: true,
        paidAmount: true,
        completedAt: true,
        createdAt: true,
      },
    });

    return {
      customerId: customer.id,
      totalVisits: customer.totalVisits,
      totalSpend: formatDecimalMoney(customer.totalSpend),
      firstVisitAt: customer.firstVisitAt,
      lastVisitAt: customer.lastVisitAt,
      orders: orders.map((o) => ({
        ...o,
        totalAmount: formatDecimalMoney(o.totalAmount),
        paidAmount: formatDecimalMoney(o.paidAmount),
      })),
    };
  }

  private async getInBusinessOrThrow(businessId: string, id: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id, businessId },
      include: { consents: true },
    });
    if (!customer) {
      throw new NotFoundException(`Customer ${id} not found`);
    }
    return customer;
  }
}
