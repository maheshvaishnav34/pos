import { BadRequestException } from '@nestjs/common';
import {
  type CashierShift,
  type Invoice,
  type Payment,
  Prisma,
  type Refund,
} from '../../../generated/prisma/client.js';

export const MONEY_ZERO = new Prisma.Decimal('0.00');

export interface DateWindowFilter {
  date?: string;
  from?: string;
  to?: string;
}

export interface PaginationParams {
  page?: number;
  limit?: number;
}

export function buildDateRangeFilter(
  query: DateWindowFilter,
): { gte?: Date; lte?: Date } | undefined {
  if (query.date) {
    const start = new Date(`${query.date}T00:00:00.000Z`);
    const end = new Date(`${query.date}T23:59:59.999Z`);
    return { gte: start, lte: end };
  }

  const gte = query.from ? new Date(query.from) : undefined;
  const lte = query.to ? new Date(query.to) : undefined;

  if (gte && lte && gte > lte) {
    throw new BadRequestException('Invalid date range: "from" must be before or equal to "to"');
  }

  if (!gte && !lte) {
    return undefined;
  }

  return {
    ...(gte ? { gte } : {}),
    ...(lte ? { lte } : {}),
  };
}

export function resolvePagination(params: PaginationParams): {
  page: number;
  limit: number;
  skip: number;
} {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(100, Math.max(1, params.limit ?? 20));
  return { page, limit, skip: (page - 1) * limit };
}

export function buildPaginationMeta(page: number, limit: number, total: number) {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export function toPositiveMoneyDecimal(value: unknown, fieldName = 'amount'): Prisma.Decimal {
  const decimal =
    value instanceof Prisma.Decimal
      ? new Prisma.Decimal(value.toFixed(2))
      : new Prisma.Decimal(String(value).trim());

  if (!decimal.isFinite() || decimal.lte(MONEY_ZERO)) {
    throw new BadRequestException(`${fieldName} must be greater than 0.00`);
  }

  return decimal.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

export function toNonNegativeMoneyDecimal(value: unknown, fieldName = 'amount'): Prisma.Decimal {
  const decimal =
    value instanceof Prisma.Decimal
      ? new Prisma.Decimal(value.toFixed(2))
      : new Prisma.Decimal(String(value).trim());

  if (!decimal.isFinite() || decimal.isNegative()) {
    throw new BadRequestException(`${fieldName} must be a non-negative monetary decimal`);
  }

  return decimal.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

export type DbPaymentRecord = Payment;
export type DbInvoiceRecord = Invoice;
export type DbRefundRecord = Refund;
export type DbCashierShiftRecord = CashierShift;
