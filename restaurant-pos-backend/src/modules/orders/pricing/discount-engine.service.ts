import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { DiscountType, Prisma, UserStatus } from '../../../generated/prisma/client.js';
import { SYSTEM_ROLE_CODES } from '../../roles/constants/rbac-catalog.js';
import type { ApplyDiscountDto } from '../dto/apply-discount.dto.js';

const ZERO = new Prisma.Decimal('0.00');
const HUNDRED = new Prisma.Decimal('100');

const MANAGER_APPROVER_ROLE_CODES = new Set<string>([
  SYSTEM_ROLE_CODES.SUPER_ADMIN,
  SYSTEM_ROLE_CODES.BUSINESS_OWNER,
  SYSTEM_ROLE_CODES.ADMIN,
  SYSTEM_ROLE_CODES.MANAGER,
]);

export interface EvaluatedDiscountResult {
  discountType: DiscountType;
  label: string;
  code: string | null;
  targetItemId: string | null;
  percentage: Prisma.Decimal | null;
  discountAmount: Prisma.Decimal;
  approvedById: string | null;
  approvalReason: string | null;
}

export interface DiscountEvaluationItemSnapshot {
  id: string;
  lineTotal: Prisma.Decimal;
  discountAmount: Prisma.Decimal;
  isCancelled: boolean;
}

@Injectable()
export class DiscountEngineService {
  constructor(private readonly prisma: PrismaService) {}

  private hasUnrestrictedDiscountRole(
    actor: AuthenticatedUser,
    businessId: string,
    outletId: string,
  ): boolean {
    if (actor.isSuperAdmin) {
      return true;
    }

    return actor.roles.some((role) => {
      if (!MANAGER_APPROVER_ROLE_CODES.has(role.code)) {
        return false;
      }
      if (role.outletId && role.outletId !== outletId) {
        return false;
      }
      if (role.businessId && role.businessId !== businessId) {
        return false;
      }
      return true;
    });
  }

  private async verifyManagerApprover(
    approverId: string,
    businessId: string,
    outletId: string,
  ): Promise<void> {
    const approver = await this.prisma.user.findUnique({
      where: { id: approverId },
      select: {
        id: true,
        status: true,
        businessUsers: {
          where: { businessId, isActive: true },
          select: { isOwner: true },
        },
        outletAccesses: {
          where: { outletId, isActive: true },
          select: { id: true },
        },
        userRoles: {
          include: {
            role: {
              select: {
                code: true,
                isActive: true,
              },
            },
          },
        },
      },
    });

    if (!approver || approver.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('Approving manager account is invalid or inactive');
    }

    const hasManagerRole = approver.userRoles.some((ur) => {
      if (!ur.role.isActive || !MANAGER_APPROVER_ROLE_CODES.has(ur.role.code)) {
        return false;
      }
      if (ur.role.code === SYSTEM_ROLE_CODES.SUPER_ADMIN) {
        return true;
      }
      if (ur.outletId && ur.outletId !== outletId) {
        return false;
      }
      if (ur.businessId && ur.businessId !== businessId) {
        return false;
      }
      return true;
    });

    const hasTenantAccess =
      approver.userRoles.some((ur) => ur.role.code === SYSTEM_ROLE_CODES.SUPER_ADMIN) ||
      approver.outletAccesses.length > 0 ||
      approver.businessUsers.length > 0;

    if (!hasManagerRole || !hasTenantAccess) {
      throw new ForbiddenException(
        'Specified approver does not hold manager override permission for this outlet',
      );
    }
  }

  async evaluateDiscount(input: {
    businessId: string;
    outletId: string;
    subtotal: Prisma.Decimal;
    existingTotalDiscount: Prisma.Decimal;
    items: DiscountEvaluationItemSnapshot[];
    dto: ApplyDiscountDto;
    actor: AuthenticatedUser;
    cashierDiscountLimitPercent: Prisma.Decimal;
  }): Promise<EvaluatedDiscountResult> {
    const rawValue = new Prisma.Decimal(input.dto.value);
    if (rawValue.lessThanOrEqualTo(ZERO)) {
      throw new BadRequestException('Discount value must be greater than zero');
    }

    let eligibleBase: Prisma.Decimal;
    if (input.dto.targetItemId) {
      const targetItem = input.items.find((i) => i.id === input.dto.targetItemId);
      if (!targetItem) {
        throw new NotFoundException('Target order item not found on this order');
      }
      if (targetItem.isCancelled) {
        throw new BadRequestException('Cannot apply discount to a cancelled order item');
      }
      const orderRemaining = Prisma.Decimal.max(
        ZERO,
        input.subtotal.minus(input.existingTotalDiscount),
      );
      eligibleBase = Prisma.Decimal.min(targetItem.lineTotal, orderRemaining);
    } else {
      eligibleBase = Prisma.Decimal.max(ZERO, input.subtotal.minus(input.existingTotalDiscount));
    }

    if (eligibleBase.lessThanOrEqualTo(ZERO)) {
      throw new BadRequestException('Order has no remaining balance available for discount');
    }

    let percentage: Prisma.Decimal | null = null;
    let discountAmount: Prisma.Decimal;
    let effectivePercent: Prisma.Decimal;

    if (input.dto.discountType === DiscountType.PERCENTAGE) {
      if (rawValue.greaterThan(HUNDRED)) {
        throw new BadRequestException('Percentage discount cannot exceed 100%');
      }
      percentage = rawValue.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      discountAmount = eligibleBase
        .times(percentage)
        .div(HUNDRED)
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      effectivePercent = percentage;
    } else {
      if (rawValue.greaterThan(eligibleBase)) {
        throw new BadRequestException(
          `Discount amount (${rawValue.toFixed(2)}) exceeds eligible subtotal (${eligibleBase.toFixed(2)})`,
        );
      }
      discountAmount = rawValue.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      effectivePercent = discountAmount
        .div(eligibleBase)
        .times(HUNDRED)
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    }

    const unrestricted = this.hasUnrestrictedDiscountRole(
      input.actor,
      input.businessId,
      input.outletId,
    );

    let resolvedApproverId: string | null = unrestricted ? input.actor.id : null;
    let resolvedApprovalReason = input.dto.approvalReason ?? null;

    if (!unrestricted && effectivePercent.greaterThan(input.cashierDiscountLimitPercent)) {
      if (!input.dto.approvedById) {
        throw new ForbiddenException(
          `Discount of ${effectivePercent.toFixed(2)}% exceeds cashier limit of ${input.cashierDiscountLimitPercent.toFixed(2)}% and requires manager override approval`,
        );
      }
      await this.verifyManagerApprover(input.dto.approvedById, input.businessId, input.outletId);
      resolvedApproverId = input.dto.approvedById;
      if (!resolvedApprovalReason) {
        resolvedApprovalReason = 'Manager override approved';
      }
    } else if (input.dto.approvedById) {
      await this.verifyManagerApprover(input.dto.approvedById, input.businessId, input.outletId);
      resolvedApproverId = input.dto.approvedById;
    }

    return {
      discountType: input.dto.discountType,
      label: input.dto.label,
      code: input.dto.code ?? null,
      targetItemId: input.dto.targetItemId ?? null,
      percentage,
      discountAmount,
      approvedById: resolvedApproverId,
      approvalReason: resolvedApprovalReason,
    };
  }
}
