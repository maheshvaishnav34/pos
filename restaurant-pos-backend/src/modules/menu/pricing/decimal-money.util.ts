import { BadRequestException } from '@nestjs/common';
import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';
import { Prisma } from '../../../generated/prisma/client.js';

const MONEY_PATTERN = /^\d+(\.\d{1,2})?$/;

export function parseNonNegativeDecimal(value: unknown, fieldName = 'price'): Prisma.Decimal {
  if (value instanceof Prisma.Decimal) {
    if (!value.isFinite() || value.isNegative()) {
      throw new BadRequestException(`${fieldName} must be a finite non-negative decimal`);
    }
    return new Prisma.Decimal(value.toFixed(2));
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) {
      throw new BadRequestException(`${fieldName} must be a non-negative monetary amount`);
    }
    const str = String(value);
    if (!MONEY_PATTERN.test(str)) {
      throw new BadRequestException(`${fieldName} must have at most 2 decimal places`);
    }
    return new Prisma.Decimal(str);
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!MONEY_PATTERN.test(trimmed)) {
      throw new BadRequestException(
        `${fieldName} must be a non-negative decimal with at most 2 decimal places`,
      );
    }
    return new Prisma.Decimal(trimmed);
  }

  throw new BadRequestException(`${fieldName} must be a valid decimal monetary amount`);
}

export function formatDecimalMoney(value: Prisma.Decimal | string | number): string {
  return new Prisma.Decimal(value).toFixed(2);
}

export function addDecimalMoney(
  a: Prisma.Decimal | string | number,
  b: Prisma.Decimal | string | number,
): Prisma.Decimal {
  return new Prisma.Decimal(a).plus(new Prisma.Decimal(b));
}

export function normalizeMoneyTransform({ value }: { value: unknown }): unknown {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  if (typeof value === 'string') {
    return value.trim();
  }
  return value;
}

export function IsNonNegativeMoney(validationOptions?: ValidationOptions): PropertyDecorator {
  return (target: object, propertyKey: string | symbol) => {
    registerDecorator({
      name: 'isNonNegativeMoney',
      target: target.constructor,
      propertyName: String(propertyKey),
      options: validationOptions,
      validator: {
        validate(value: unknown): boolean {
          if (typeof value === 'number') {
            return Number.isFinite(value) && value >= 0 && MONEY_PATTERN.test(String(value));
          }
          if (typeof value === 'string') {
            return MONEY_PATTERN.test(value.trim());
          }
          return false;
        },
        defaultMessage(args: ValidationArguments): string {
          return `${args.property} must be a non-negative monetary value with up to 2 decimal places`;
        },
      },
    });
  };
}
