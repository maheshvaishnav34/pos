import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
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
} from 'class-validator';
import { trimString } from '../../../common/utils/query.util.js';
import { LoyaltyTxType } from '../../../generated/prisma/enums.js';
import {
  IsNonNegativeMoney,
  normalizeMoneyTransform,
} from '../../menu/pricing/decimal-money.util.js';

export class CreateLoyaltyTierDto {
  @ApiProperty({ example: 'GOLD' })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  name!: string;

  @ApiProperty({ example: '500.00' })
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  minimumPoints!: string;

  @ApiPropertyOptional({ example: '1.50', default: '1.00' })
  @IsOptional()
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  multiplier?: string;

  @ApiPropertyOptional({ example: { prioritySeating: true } })
  @IsOptional()
  @IsObject()
  benefits?: Record<string, unknown>;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class UpdateLoyaltyTierDto {
  @ApiPropertyOptional({ example: 'PLATINUM' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  name?: string;

  @ApiPropertyOptional({ example: '1000.00' })
  @IsOptional()
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  minimumPoints?: string;

  @ApiPropertyOptional({ example: '2.00' })
  @IsOptional()
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  multiplier?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  benefits?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class RecordLoyaltyTxDto {
  @ApiProperty({ example: '22222222-2222-4222-8222-222222222222' })
  @IsUUID()
  outletId!: string;

  @ApiProperty({ enum: LoyaltyTxType, example: LoyaltyTxType.EARN })
  @IsEnum(LoyaltyTxType)
  txType!: LoyaltyTxType;

  @ApiProperty({ example: '25.00' })
  @Transform(normalizeMoneyTransform)
  @IsString()
  points!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  orderId?: string;

  @ApiPropertyOptional({ example: 'ORDER' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(64)
  referenceType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  referenceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

export class RedeemLoyaltyDto {
  @ApiProperty({ example: '22222222-2222-4222-8222-222222222222' })
  @IsUUID()
  outletId!: string;

  @ApiProperty({ example: '50.00' })
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  points!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  orderId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class ListLoyaltyLedgerQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
