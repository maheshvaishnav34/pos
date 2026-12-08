import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsObject, IsOptional, IsString, MinLength } from 'class-validator';
import { trimString } from '../../../common/utils/query.util.js';
import { ReportExportFormat } from '../../../generated/prisma/enums.js';

export class RequestReportExportDto {
  @ApiProperty({
    example: 'SALES_SUMMARY',
    description:
      'SALES_SUMMARY | PAYMENTS_SUMMARY | INVENTORY_STATUS | MENU_TOP_ITEMS | STAFF_SHIFTS | FINANCE_SUMMARY',
  })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  reportType!: string;

  @ApiProperty({ example: { from: '2026-11-01', to: '2026-11-30' } })
  @IsObject()
  parameters!: Record<string, unknown>;

  @ApiPropertyOptional({ enum: ReportExportFormat, default: ReportExportFormat.CSV })
  @IsOptional()
  @IsEnum(ReportExportFormat)
  format?: ReportExportFormat;
}
