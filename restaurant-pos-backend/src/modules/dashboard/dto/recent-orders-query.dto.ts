import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { trimUppercase } from '../../../common/utils/query.util.js';
import { DashboardFilterQueryDto } from './dashboard-filter-query.dto.js';

export class RecentOrdersQueryDto extends DashboardFilterQueryDto {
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

  @ApiPropertyOptional({
    example: 'COMPLETED',
    description: 'Optional order status filter (e.g., COMPLETED, PENDING, CANCELLED)',
  })
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @MaxLength(32)
  status?: string;
}
