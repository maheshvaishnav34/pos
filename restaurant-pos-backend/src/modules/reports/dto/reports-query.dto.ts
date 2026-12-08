import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { trimString } from '../../../common/utils/query.util.js';

export class DateRangeQueryDto {
  @ApiProperty({ example: '2026-11-01', description: 'Start date (YYYY-MM-DD or ISO-8601)' })
  @Transform(trimString)
  @IsString()
  from!: string;

  @ApiProperty({ example: '2026-11-30', description: 'End date (YYYY-MM-DD or ISO-8601)' })
  @Transform(trimString)
  @IsString()
  to!: string;
}

export class HourlySalesQueryDto {
  @ApiProperty({ example: '2026-11-30', description: 'Target date (YYYY-MM-DD)' })
  @Transform(trimString)
  @IsString()
  date!: string;
}

export class InventoryMovementReportQueryDto extends DateRangeQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ingredientId?: string;
}

export class TopItemsReportQueryDto extends DateRangeQueryDto {
  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class AuditLogReportQueryDto extends DateRangeQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  action?: string;
}
