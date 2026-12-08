import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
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
  ValidateIf,
} from 'class-validator';
import { trimString, trimUppercase } from '../../../../common/utils/query.util.js';
import { MenuItemType, MenuRecordStatus } from '../../../../generated/prisma/enums.js';
import { IsNonNegativeMoney, normalizeMoneyTransform } from '../../pricing/decimal-money.util.js';

export class CreateMenuItemDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  businessId?: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  categoryId!: string;

  @ApiProperty({ example: 'Paneer Tikka Masala' })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional({ example: 'Char-grilled cottage cheese simmered in spiced tomato gravy' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ example: 'https://cdn.example.com/items/paneer-tikka.jpg' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  image?: string;

  @ApiPropertyOptional({ example: 'SKU-PNR-001' })
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @Matches(/^[A-Z0-9][A-Z0-9_-]{1,63}$/, {
    message: 'sku must be 2-64 uppercase alphanumeric characters, hyphens, or underscores',
  })
  sku?: string;

  @ApiPropertyOptional({ example: 'PTM' })
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @MaxLength(32)
  shortCode?: string;

  @ApiPropertyOptional({ example: '8901234567890' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(64)
  barcode?: string;

  @ApiPropertyOptional({ enum: MenuItemType, default: MenuItemType.VEG })
  @IsOptional()
  @IsEnum(MenuItemType)
  itemType?: MenuItemType;

  @ApiProperty({ example: '280.00', description: 'Non-negative decimal price string or number' })
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  basePrice!: string;

  @ApiPropertyOptional({ example: 'GST_5' })
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @MaxLength(64)
  taxClassCode?: string;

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

export class UpdateMenuItemDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  categoryId?: string;

  @ApiPropertyOptional({ example: 'Paneer Tikka Masala Special' })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional({ nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  image?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimUppercase)
  @IsString()
  @Matches(/^[A-Z0-9][A-Z0-9_-]{1,63}$/, {
    message: 'sku must be 2-64 uppercase alphanumeric characters, hyphens, or underscores',
  })
  sku?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimUppercase)
  @IsString()
  @MaxLength(32)
  shortCode?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(64)
  barcode?: string | null;

  @ApiPropertyOptional({ enum: MenuItemType })
  @IsOptional()
  @IsEnum(MenuItemType)
  itemType?: MenuItemType;

  @ApiPropertyOptional({ example: '299.00' })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  basePrice?: string;

  @ApiPropertyOptional({ nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimUppercase)
  @IsString()
  @MaxLength(64)
  taxClassCode?: string | null;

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

export class ListMenuItemsQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  businessId?: string;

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
    description: 'Search by item name, description, SKU, shortCode, or barcode',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  categoryId?: string;

  @ApiPropertyOptional({ enum: MenuItemType })
  @IsOptional()
  @IsEnum(MenuItemType)
  itemType?: MenuItemType;

  @ApiPropertyOptional({ enum: MenuRecordStatus })
  @IsOptional()
  @IsEnum(MenuRecordStatus)
  status?: MenuRecordStatus;
}

export class DuplicateMenuItemDto {
  @ApiPropertyOptional({ example: 'Paneer Tikka Masala (Chef Special)' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  newName?: string;

  @ApiPropertyOptional({ example: 'SKU-PNR-002' })
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @Matches(/^[A-Z0-9][A-Z0-9_-]{1,63}$/)
  newSku?: string;
}

export class MenuItemVariantSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ nullable: true })
  sku!: string | null;

  @ApiProperty({ example: '199.00' })
  price!: string;

  @ApiProperty()
  isAvailable!: boolean;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty({ enum: MenuRecordStatus })
  status!: MenuRecordStatus;
}

export class MenuItemResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  businessId!: string;

  @ApiProperty({ format: 'uuid' })
  categoryId!: string;

  @ApiPropertyOptional()
  categoryName?: string;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ nullable: true })
  description!: string | null;

  @ApiPropertyOptional({ nullable: true })
  image!: string | null;

  @ApiPropertyOptional({ nullable: true })
  sku!: string | null;

  @ApiPropertyOptional({ nullable: true })
  shortCode!: string | null;

  @ApiPropertyOptional({ nullable: true })
  barcode!: string | null;

  @ApiProperty({ enum: MenuItemType })
  itemType!: MenuItemType;

  @ApiProperty({ example: '280.00' })
  basePrice!: string;

  @ApiPropertyOptional({ nullable: true })
  taxClassCode!: string | null;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty({ enum: MenuRecordStatus })
  status!: MenuRecordStatus;

  @ApiPropertyOptional({ type: [MenuItemVariantSummaryDto] })
  variants?: MenuItemVariantSummaryDto[];

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
