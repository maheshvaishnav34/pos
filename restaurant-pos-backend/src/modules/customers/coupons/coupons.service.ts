import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { Prisma } from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type {
  CreateCouponDto,
  ListCouponsQueryDto,
  UpdateCouponDto,
  ValidateCouponDto,
} from '../dto/coupon.dto.js';
import { CouponValidationService } from './coupon-validation.service.js';

function serializeCoupon(coupon: {
  id: string;
  businessId: string;
  code: string;
  name: string;
  description: string | null;
  couponType: string;
  discountValue: Prisma.Decimal;
  minimumOrderAmount: Prisma.Decimal | null;
  maximumDiscountAmount: Prisma.Decimal | null;
  applicableItemIds: string[];
  usageLimit: number | null;
  perCustomerLimit: number;
  usageCount: number;
  isActive: boolean;
  validFrom: Date;
  validTo: Date;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    ...coupon,
    discountValue: formatDecimalMoney(coupon.discountValue),
    minimumOrderAmount: coupon.minimumOrderAmount
      ? formatDecimalMoney(coupon.minimumOrderAmount)
      : null,
    maximumDiscountAmount: coupon.maximumDiscountAmount
      ? formatDecimalMoney(coupon.maximumDiscountAmount)
      : null,
  };
}

@Injectable()
export class CouponsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly couponValidation: CouponValidationService,
    private readonly auditService: AuditService,
  ) {}

  async create(
    businessId: string,
    dto: CreateCouponDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const validFrom = new Date(dto.validFrom);
    const validTo = new Date(dto.validTo);
    if (validFrom >= validTo) {
      throw new BadRequestException('validFrom must be earlier than validTo');
    }

    const existing = await this.prisma.coupon.findFirst({
      where: { businessId, code: dto.code },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Coupon code '${dto.code}' already exists in this business`);
    }

    const created = await this.prisma.coupon.create({
      data: {
        businessId,
        code: dto.code,
        name: dto.name,
        description: dto.description ?? null,
        couponType: dto.couponType,
        discountValue: new Prisma.Decimal(dto.discountValue).toDecimalPlaces(2),
        minimumOrderAmount: dto.minimumOrderAmount
          ? new Prisma.Decimal(dto.minimumOrderAmount).toDecimalPlaces(2)
          : null,
        maximumDiscountAmount: dto.maximumDiscountAmount
          ? new Prisma.Decimal(dto.maximumDiscountAmount).toDecimalPlaces(2)
          : null,
        applicableItemIds: dto.applicableItemIds ?? [],
        usageLimit: dto.usageLimit ?? null,
        perCustomerLimit: dto.perCustomerLimit ?? 1,
        isActive: dto.isActive ?? true,
        validFrom,
        validTo,
        createdById: actor.id,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId,
      outletId: null,
      action: 'coupon.created',
      targetType: 'COUPON',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: { code: created.code, couponType: created.couponType },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return serializeCoupon(created);
  }

  async findAll(businessId: string, query: ListCouponsQueryDto, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.CouponWhereInput = { businessId };
    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    const [items, total] = await Promise.all([
      this.prisma.coupon.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.coupon.count({ where }),
    ]);

    return {
      items: items.map((c) => serializeCoupon(c)),
      total,
      page,
      limit,
    };
  }

  async findOne(businessId: string, id: string, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    const coupon = await this.getInBusinessOrThrow(businessId, id);
    return serializeCoupon(coupon);
  }

  async update(businessId: string, id: string, dto: UpdateCouponDto, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    const existing = await this.getInBusinessOrThrow(businessId, id);

    const nextFrom = dto.validFrom ? new Date(dto.validFrom) : existing.validFrom;
    const nextTo = dto.validTo ? new Date(dto.validTo) : existing.validTo;
    if (nextFrom >= nextTo) {
      throw new BadRequestException('validFrom must be earlier than validTo');
    }

    const updated = await this.prisma.coupon.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.discountValue !== undefined && {
          discountValue: new Prisma.Decimal(dto.discountValue).toDecimalPlaces(2),
        }),
        ...(dto.minimumOrderAmount !== undefined && {
          minimumOrderAmount: new Prisma.Decimal(dto.minimumOrderAmount).toDecimalPlaces(2),
        }),
        ...(dto.maximumDiscountAmount !== undefined && {
          maximumDiscountAmount: new Prisma.Decimal(dto.maximumDiscountAmount).toDecimalPlaces(2),
        }),
        ...(dto.applicableItemIds !== undefined && { applicableItemIds: dto.applicableItemIds }),
        ...(dto.usageLimit !== undefined && { usageLimit: dto.usageLimit }),
        ...(dto.perCustomerLimit !== undefined && { perCustomerLimit: dto.perCustomerLimit }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        ...(dto.validFrom !== undefined && { validFrom: nextFrom }),
        ...(dto.validTo !== undefined && { validTo: nextTo }),
      },
    });

    return serializeCoupon(updated);
  }

  async remove(businessId: string, id: string, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    await this.getInBusinessOrThrow(businessId, id);

    const updated = await this.prisma.coupon.update({
      where: { id },
      data: { isActive: false },
    });

    return serializeCoupon(updated);
  }

  async validateCoupon(dto: ValidateCouponDto, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, dto.businessId);
    return this.couponValidation.validate({
      businessId: dto.businessId,
      code: dto.code,
      orderAmount: new Prisma.Decimal(dto.orderAmount),
      customerId: dto.customerId,
      itemIds: dto.itemIds,
    });
  }

  private async getInBusinessOrThrow(businessId: string, id: string) {
    const coupon = await this.prisma.coupon.findFirst({
      where: { id, businessId },
    });
    if (!coupon) {
      throw new NotFoundException(`Coupon ${id} not found`);
    }
    return coupon;
  }
}
