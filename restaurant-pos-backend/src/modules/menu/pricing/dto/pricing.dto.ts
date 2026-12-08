import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsDateString, IsOptional, IsUUID, ValidateIf } from 'class-validator';
import { IsNonNegativeMoney, normalizeMoneyTransform } from '../decimal-money.util.js';

export class UpsertMenuPriceDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  menuItemId?: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID('4')
  variantId?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID('4')
  outletId?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID('4')
  channelId?: string | null;

  @ApiProperty({ example: '349.00' })
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  price!: string;

  @ApiPropertyOptional({ example: '2026-01-01T00:00:00.000Z', nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsDateString()
  effectiveFrom?: string | null;

  @ApiPropertyOptional({ example: '2026-12-31T23:59:59.000Z', nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsDateString()
  effectiveTo?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ResolveItemPriceQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  outletId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  channelId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  variantId?: string;

  @ApiPropertyOptional({ example: '2026-06-01T18:30:00.000Z' })
  @IsOptional()
  @IsDateString()
  at?: string;
}

export class MenuPriceRuleResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  businessId!: string;

  @ApiProperty()
  menuItemId!: string;

  @ApiPropertyOptional({ nullable: true })
  variantId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  outletId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  channelId!: string | null;

  @ApiProperty()
  price!: string;

  @ApiPropertyOptional({ nullable: true })
  effectiveFrom!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  effectiveTo!: Date | null;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export type PriceResolutionSource =
  | 'OUTLET_CHANNEL'
  | 'OUTLET_SCHEDULE'
  | 'OUTLET_PRICE'
  | 'OUTLET_CUSTOM_PRICE'
  | 'CHANNEL_PRICE'
  | 'CHANNEL_ITEM_PRICE'
  | 'BUSINESS_SCHEDULE'
  | 'BUSINESS_PRICE_RULE'
  | 'VARIANT_DEFAULT'
  | 'BUSINESS_DEFAULT';

export class ResolvedItemPriceResponseDto {
  @ApiProperty()
  menuItemId!: string;

  @ApiPropertyOptional({ nullable: true })
  variantId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  outletId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  channelId!: string | null;

  @ApiProperty()
  effectivePrice!: string;

  @ApiProperty()
  source!: PriceResolutionSource;

  @ApiPropertyOptional({ nullable: true })
  appliedScheduleName!: string | null;

  @ApiProperty()
  evaluatedAt!: Date;

  @ApiProperty()
  evaluatedTimezone!: string;

  @ApiProperty({ type: Object })
  taxClass!: {
    taxClassCode: string | null;
    configured: boolean;
    note: string;
  };
}

export class ItemPricingOverviewResponseDto {
  @ApiProperty()
  menuItemId!: string;

  @ApiProperty()
  basePrice!: string;

  @ApiPropertyOptional({ nullable: true })
  taxClassCode!: string | null;

  @ApiProperty({ type: ResolvedItemPriceResponseDto })
  resolvedPrice!: ResolvedItemPriceResponseDto;

  @ApiProperty({ type: [MenuPriceRuleResponseDto] })
  priceRules!: MenuPriceRuleResponseDto[];
}
