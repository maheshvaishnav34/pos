import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { trimString, trimUppercase } from '../../../common/utils/query.util.js';
import { KotStatus } from '../../../generated/prisma/enums.js';

export class RejectKotDto {
  @ApiProperty({ example: 'Paneer out of stock in tandoor section' })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(300)
  reason!: string;
}

export class RefireKotDto {
  @ApiPropertyOptional({ example: 'HOT_KITCHEN' })
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @MaxLength(64)
  stationCode?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  itemIds?: string[];
}

export class ListKotsQueryDto {
  @ApiPropertyOptional({ enum: KotStatus })
  @IsOptional()
  @IsEnum(KotStatus)
  status?: KotStatus;

  @ApiPropertyOptional({ example: 'TANDOOR' })
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @MaxLength(64)
  stationCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  orderId?: string;

  @ApiPropertyOptional({ example: '2026-11-28' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be in YYYY-MM-DD format' })
  date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ example: 20, default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}
