import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { trimString, trimUppercase } from '../../../../common/utils/query.util.js';
import { MenuRecordStatus } from '../../../../generated/prisma/enums.js';
import { IsNonNegativeMoney, normalizeMoneyTransform } from '../../pricing/decimal-money.util.js';

export class CreateMenuItemVariantDto {
  @ApiProperty({ example: 'Large' })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ example: 'SKU-PIZZA-LRG' })
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @Matches(/^[A-Z0-9][A-Z0-9_-]{1,63}$/, {
    message: 'sku must be 2-64 uppercase alphanumeric characters, hyphens, or underscores',
  })
  sku?: string;

  @ApiProperty({ example: '399.00' })
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  price!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @ApiPropertyOptional({ enum: MenuRecordStatus, default: MenuRecordStatus.ACTIVE })
  @IsOptional()
  @IsEnum(MenuRecordStatus)
  status?: MenuRecordStatus;
}

export class UpdateMenuItemVariantDto {
  @ApiPropertyOptional({ example: 'Extra Large' })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimUppercase)
  @IsString()
  @Matches(/^[A-Z0-9][A-Z0-9_-]{1,63}$/, {
    message: 'sku must be 2-64 uppercase alphanumeric characters, hyphens, or underscores',
  })
  sku?: string | null;

  @ApiPropertyOptional({ example: '449.00' })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  price?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @ApiPropertyOptional({ enum: MenuRecordStatus })
  @IsOptional()
  @IsEnum(MenuRecordStatus)
  status?: MenuRecordStatus;
}

export class VariantResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  businessId!: string;

  @ApiProperty({ format: 'uuid' })
  menuItemId!: string;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ nullable: true })
  sku!: string | null;

  @ApiProperty({ example: '399.00' })
  price!: string;

  @ApiProperty()
  isAvailable!: boolean;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty({ enum: MenuRecordStatus })
  status!: MenuRecordStatus;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
