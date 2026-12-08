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
import { trimString, trimUppercase } from '../../../common/utils/query.util.js';
import { InvoiceStatus } from '../../../generated/prisma/enums.js';

export class IssueInvoiceDto {
  @ApiPropertyOptional({ example: 'Rahul Sharma' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  guestName?: string;

  @ApiPropertyOptional({ example: '+919876543210' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(30)
  guestPhone?: string;

  @ApiPropertyOptional({ example: '27AAACB1234F1Z5' })
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @MaxLength(32)
  guestGstin?: string;
}

export class CancelInvoiceDto {
  @ApiProperty({ example: 'Incorrect GSTIN entered on customer tax invoice' })
  @Transform(trimString)
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason!: string;
}

export class ListInvoicesQueryDto {
  @ApiPropertyOptional({ enum: InvoiceStatus })
  @IsOptional()
  @IsEnum(InvoiceStatus)
  status?: InvoiceStatus;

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
