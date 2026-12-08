import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { trimString } from '../../../common/utils/query.util.js';
import { PaymentMethod, PaymentStatus } from '../../../generated/prisma/enums.js';
import {
  IsNonNegativeMoney,
  normalizeMoneyTransform,
} from '../../menu/pricing/decimal-money.util.js';

export class PaymentTenderItemDto {
  @ApiProperty({ enum: PaymentMethod, example: PaymentMethod.CASH })
  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;

  @ApiProperty({ example: '150.00', description: 'Positive decimal monetary amount' })
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  amount!: string;

  @ApiPropertyOptional({ example: 'UTR123456789' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  referenceNumber?: string;

  @ApiPropertyOptional({ example: 'pay_Rzp987654321' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  gatewayTransactionId?: string;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  gatewayResponse?: Record<string, unknown>;

  @ApiPropertyOptional({ example: 'Paid via UPI counter QR' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class CollectPaymentDto {
  @ApiPropertyOptional({ enum: PaymentMethod, example: PaymentMethod.CASH })
  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;

  @ApiPropertyOptional({ example: '200.00' })
  @IsOptional()
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  amount?: string;

  @ApiPropertyOptional({ example: 'REF-001' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  referenceNumber?: string;

  @ApiPropertyOptional({ example: 'txn_abc123' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  gatewayTransactionId?: string;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  gatewayResponse?: Record<string, unknown>;

  @ApiPropertyOptional({ example: 'Cash counter settlement' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  notes?: string;

  @ApiPropertyOptional({
    type: [PaymentTenderItemDto],
    description: 'Multi-tender split payments collected in a single request',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PaymentTenderItemDto)
  payments?: PaymentTenderItemDto[];

  @ApiPropertyOptional({
    description: 'Explicit cashier shift UUID (defaults to caller open shift)',
  })
  @IsOptional()
  @IsUUID()
  shiftId?: string;
}

export class VoidPaymentDto {
  @ApiProperty({ example: 'Duplicate tender entry recorded by mistake' })
  @Transform(trimString)
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason!: string;
}

export class ListPaymentsQueryDto {
  @ApiPropertyOptional({ enum: PaymentMethod })
  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;

  @ApiPropertyOptional({ enum: PaymentStatus })
  @IsOptional()
  @IsEnum(PaymentStatus)
  status?: PaymentStatus;

  @ApiPropertyOptional({ example: '2026-11-30' })
  @IsOptional()
  @IsDateString()
  date?: string;

  @ApiPropertyOptional({ example: '2026-11-01T00:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-30T23:59:59.999Z' })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
