import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { trimString } from '../../../../common/utils/query.util.js';
import { ComboSelectionMode, MenuRecordStatus } from '../../../../generated/prisma/enums.js';
import { IsNonNegativeMoney, normalizeMoneyTransform } from '../../pricing/decimal-money.util.js';

export class ComboItemInputDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  menuItemId!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID('4')
  variantId?: string | null;

  @ApiPropertyOptional({ example: 'Beverage', nullable: true })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  groupName?: string | null;

  @ApiPropertyOptional({ enum: ComboSelectionMode, default: ComboSelectionMode.REQUIRED })
  @IsOptional()
  @IsEnum(ComboSelectionMode)
  selectionMode?: ComboSelectionMode;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isSelectable?: boolean;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity?: number;

  @ApiPropertyOptional({ example: '30.00', default: '0.00' })
  @IsOptional()
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  additionalPrice?: string;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class CreateComboDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  businessId?: string;

  @ApiProperty({ example: 'Classic Burger Meal' })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional({ example: 'Signature burger with crispy fries and beverage' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  image?: string;

  @ApiProperty({ example: '349.00' })
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  comboPrice!: string;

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

  @ApiProperty({ type: [ComboItemInputDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ComboItemInputDto)
  items!: ComboItemInputDto[];
}

export class UpdateComboDto {
  @ApiPropertyOptional({ example: 'Classic Burger Meal Deluxe' })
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
  @MaxLength(500)
  description?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  image?: string | null;

  @ApiPropertyOptional({ example: '379.00' })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  comboPrice?: string;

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

  @ApiPropertyOptional({ type: [ComboItemInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ComboItemInputDto)
  items?: ComboItemInputDto[];
}

export class ListCombosQueryDto {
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

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: MenuRecordStatus })
  @IsOptional()
  @IsEnum(MenuRecordStatus)
  status?: MenuRecordStatus;
}

export class ComboItemResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  menuItemId!: string;

  @ApiProperty()
  menuItemName!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  variantId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  variantName!: string | null;

  @ApiPropertyOptional({ nullable: true })
  groupName!: string | null;

  @ApiProperty({ enum: ComboSelectionMode })
  selectionMode!: ComboSelectionMode;

  @ApiProperty()
  isSelectable!: boolean;

  @ApiProperty()
  quantity!: number;

  @ApiProperty({ example: '30.00' })
  additionalPrice!: string;

  @ApiProperty()
  sortOrder!: number;
}

export class ComboResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  businessId!: string;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ nullable: true })
  description!: string | null;

  @ApiPropertyOptional({ nullable: true })
  image!: string | null;

  @ApiProperty({ example: '349.00' })
  comboPrice!: string;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty({ enum: MenuRecordStatus })
  status!: MenuRecordStatus;

  @ApiProperty({ type: [ComboItemResponseDto] })
  items!: ComboItemResponseDto[];

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
