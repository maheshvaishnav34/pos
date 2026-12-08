import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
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
} from 'class-validator';
import { trimString } from '../../../common/utils/query.util.js';
import { ShiftStatus } from '../../../generated/prisma/enums.js';
import {
  IsNonNegativeMoney,
  normalizeMoneyTransform,
} from '../../menu/pricing/decimal-money.util.js';

export class CloseShiftDto {
  @ApiProperty({ example: '5450.00', description: 'Actual counted physical cash balance' })
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  closingBalance!: string;

  @ApiPropertyOptional({ example: 'Matched physical register drawer count' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(300)
  varianceReason?: string;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    example: { '500': 10, '100': 4, '50': 1 },
  })
  @IsOptional()
  @IsObject()
  denominations?: Record<string, unknown>;

  @ApiPropertyOptional({ description: 'Manager user UUID signing off shift variance' })
  @IsOptional()
  @IsUUID()
  managerApprovedById?: string;

  @ApiPropertyOptional({ description: 'Optional shift UUID (defaults to caller OPEN shift)' })
  @IsOptional()
  @IsUUID()
  shiftId?: string;
}

export class ListShiftsQueryDto {
  @ApiPropertyOptional({ enum: ShiftStatus })
  @IsOptional()
  @IsEnum(ShiftStatus)
  status?: ShiftStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cashierId?: string;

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
