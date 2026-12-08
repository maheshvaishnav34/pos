import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Max, Min, MinLength } from 'class-validator';
import { trimString } from '../../../common/utils/query.util.js';
import { normalizeMoneyTransform } from '../../menu/pricing/decimal-money.util.js';

export class CloseDayDto {
  @ApiPropertyOptional({ example: '2026-11-30', description: 'Optional YYYY-MM-DD date' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  businessDate?: string;

  @ApiPropertyOptional({ example: '0.00' })
  @IsOptional()
  @Transform(normalizeMoneyTransform)
  @IsString()
  @Matches(/^-?\d+(\.\d{1,2})?$/, { message: 'cashVariance must be a valid decimal amount' })
  cashVariance?: string;

  @ApiPropertyOptional({ example: 'All registers reconciled' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  notes?: string;
}

export class LockDayDto {
  @ApiPropertyOptional({ example: '2026-11-30' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  businessDate?: string;
}

export class ReopenDayDto {
  @ApiPropertyOptional({ example: '2026-11-30' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  businessDate?: string;

  @ApiProperty({ example: 'Need to adjust missed cash refund entry' })
  @Transform(trimString)
  @IsString()
  @MinLength(3)
  reason!: string;
}

export class DayEndHistoryQueryDto {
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
