import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { parseOptionalBooleanQuery, trimString } from '../../../../common/utils/query.util.js';
import { IsNonNegativeMoney, normalizeMoneyTransform } from '../../pricing/decimal-money.util.js';

export class OutletMenuCategoryOverrideDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  categoryId!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrderOverride?: number | null;
}

export class OutletMenuItemOverrideDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  menuItemId!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @ApiPropertyOptional({ example: '275.00', nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  customPrice?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isCustomized?: boolean;
}

export class UpdateOutletMenuDto {
  @ApiPropertyOptional({ example: 'Indiranagar Branch Menu', nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  name?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  useBusinessDefault?: boolean;

  @ApiPropertyOptional({ type: [OutletMenuCategoryOverrideDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OutletMenuCategoryOverrideDto)
  categories?: OutletMenuCategoryOverrideDto[];

  @ApiPropertyOptional({ type: [OutletMenuItemOverrideDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OutletMenuItemOverrideDto)
  items?: OutletMenuItemOverrideDto[];
}

export class GetOutletMenuQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  channelId?: string;

  @ApiPropertyOptional({ example: '2026-06-01T10:30:00.000Z' })
  @IsOptional()
  @IsDateString()
  at?: string;

  @ApiPropertyOptional({ type: Boolean, default: true })
  @IsOptional()
  @Transform(parseOptionalBooleanQuery)
  @IsBoolean()
  includeUnavailable?: boolean;
}

export class OutletResolvedMenuResponseDto {
  @ApiProperty()
  outletId!: string;

  @ApiProperty()
  businessId!: string;

  @ApiProperty()
  timezone!: string;

  @ApiProperty()
  useBusinessDefault!: boolean;

  @ApiPropertyOptional({ nullable: true })
  lastPublishedVersionId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  lastPublishedAt!: Date | null;

  @ApiProperty()
  evaluatedAt!: Date;

  @ApiProperty({ type: [Object] })
  categories!: Array<{
    id: string;
    name: string;
    description: string | null;
    image: string | null;
    parentId: string | null;
    sortOrder: number;
    isEnabled: boolean;
  }>;

  @ApiProperty({ type: [Object] })
  items!: Array<{
    id: string;
    categoryId: string;
    name: string;
    description: string | null;
    image: string | null;
    sku: string | null;
    shortCode: string | null;
    barcode: string | null;
    itemType: string;
    basePrice: string;
    effectivePrice: string;
    priceSource: string;
    isEnabled: boolean;
    isAvailable: boolean;
    availabilityReasonCode: string;
    availabilityReasonMessage: string | null;
    isCustomized: boolean;
    variants: Array<{
      id: string;
      name: string;
      sku: string | null;
      basePrice: string;
      effectivePrice: string;
      isAvailable: boolean;
    }>;
    modifierGroups: Array<{
      id: string;
      name: string;
      isMandatory: boolean;
      minSelections: number;
      maxSelections: number;
      options: Array<{
        id: string;
        name: string;
        additionalPrice: string;
        maxQuantity: number;
        isDefault: boolean;
      }>;
    }>;
  }>;

  @ApiProperty({ type: [Object] })
  combos!: Array<{
    id: string;
    name: string;
    description: string | null;
    image: string | null;
    comboPrice: string;
  }>;
}
