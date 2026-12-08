import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { trimString } from '../../../common/utils/query.util.js';
import { RefundStatus } from '../../../generated/prisma/enums.js';
import {
  IsNonNegativeMoney,
  normalizeMoneyTransform,
} from '../../menu/pricing/decimal-money.util.js';

export class RefundRequestDto {
  @ApiProperty({
    example: '100.00',
    description: 'Refund amount (must not exceed refundable balance)',
  })
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  amount!: string;

  @ApiProperty({ example: 'Wrong item billed by cashier' })
  @Transform(trimString)
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason!: string;
}

export class ListRefundsQueryDto {
  @ApiPropertyOptional({ enum: RefundStatus })
  @IsOptional()
  @IsEnum(RefundStatus)
  status?: RefundStatus;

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
