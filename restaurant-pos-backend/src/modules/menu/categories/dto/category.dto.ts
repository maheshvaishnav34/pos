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
import { parseOptionalBooleanQuery, trimString } from '../../../../common/utils/query.util.js';
import { MenuRecordStatus } from '../../../../generated/prisma/enums.js';

export class CreateMenuCategoryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  businessId?: string;

  @ApiProperty({ example: 'Main Course' })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional({ example: 'Signature curries, biryanis, and breads' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ example: 'https://cdn.example.com/categories/main.jpg' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  image?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Optional parent category ID for subcategories',
  })
  @IsOptional()
  @IsUUID('4')
  parentId?: string;

  @ApiPropertyOptional({ example: 1, default: 0 })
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

export class UpdateMenuCategoryDto {
  @ApiPropertyOptional({ example: 'Indian Main Course' })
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

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsUUID('4')
  parentId?: string | null;

  @ApiPropertyOptional()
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

export class ListMenuCategoriesQueryDto {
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

  @ApiPropertyOptional({ default: 50, minimum: 1, maximum: 100 })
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

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  parentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(parseOptionalBooleanQuery)
  @IsBoolean()
  rootOnly?: boolean;
}

export class CategorySortOrderItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  categoryId!: string;

  @ApiProperty({ minimum: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder!: number;
}

export class ReorderMenuCategoriesDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  businessId?: string;

  @ApiProperty({ type: [CategorySortOrderItemDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => CategorySortOrderItemDto)
  items!: CategorySortOrderItemDto[];
}

export class DeleteMenuCategoryQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Optional target category ID in the same business to safely reassign items before deleting',
  })
  @IsOptional()
  @IsUUID('4')
  moveItemsToCategoryId?: string;
}

export class DuplicateMenuCategoryDto {
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  includeItems?: boolean;
}

export class MenuCategoryResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  businessId!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  parentId!: string | null;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ nullable: true })
  description!: string | null;

  @ApiPropertyOptional({ nullable: true })
  image!: string | null;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty({ enum: MenuRecordStatus })
  status!: MenuRecordStatus;

  @ApiPropertyOptional()
  itemsCount?: number;

  @ApiPropertyOptional()
  childrenCount?: number;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
