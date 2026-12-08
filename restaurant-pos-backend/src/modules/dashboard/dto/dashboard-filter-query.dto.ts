import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, IsUUID, Matches } from 'class-validator';
import { trimString } from '../../../common/utils/query.util.js';
import { IsIanaTimezone } from '../../../common/validators/timezone.validator.js';
import { DashboardPeriodPreset } from '../interfaces/dashboard-query.interface.js';

export class DashboardFilterQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Filter analytics to an authorized business',
  })
  @IsOptional()
  @IsUUID('4')
  businessId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Filter analytics to an authorized outlet',
  })
  @IsOptional()
  @IsUUID('4')
  outletId?: string;

  @ApiPropertyOptional({
    enum: DashboardPeriodPreset,
    example: DashboardPeriodPreset.TODAY,
    description: 'Predefined reporting period preset',
  })
  @IsOptional()
  @IsEnum(DashboardPeriodPreset)
  period?: DashboardPeriodPreset;

  @ApiPropertyOptional({
    example: '2026-11-01',
    description: 'Custom range start date in YYYY-MM-DD (interpreted in resolved timezone)',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'startDate must be formatted as YYYY-MM-DD',
  })
  startDate?: string;

  @ApiPropertyOptional({
    example: '2026-11-27',
    description: 'Custom range end date in YYYY-MM-DD (interpreted in resolved timezone)',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'endDate must be formatted as YYYY-MM-DD',
  })
  endDate?: string;

  @ApiPropertyOptional({
    example: 'Asia/Kolkata',
    description:
      'IANA timezone override (defaults to outlet timezone, then business timezone, then UTC)',
  })
  @IsOptional()
  @Transform(trimString)
  @IsIanaTimezone()
  timezone?: string;
}
