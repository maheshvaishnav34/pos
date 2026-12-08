import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { trimString } from '../../../../common/utils/query.util.js';
import { MenuStockStatus } from '../../../../generated/prisma/enums.js';

export class UpdateItemAvailabilityDto {
  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    description: 'Outlet ID for outlet-specific toggle; omit or null for business-wide toggle',
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID('4')
  outletId?: string | null;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  isManuallyEnabled?: boolean;

  @ApiPropertyOptional({ enum: MenuStockStatus })
  @IsOptional()
  @IsEnum(MenuStockStatus)
  stockStatus?: MenuStockStatus;

  @ApiPropertyOptional({ example: 'Out of fresh paneer for dinner rush', nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(255)
  unavailableReason?: string | null;
}

export class CheckItemAvailabilityQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  outletId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  channelId?: string;

  @ApiPropertyOptional({ example: '2026-06-01T08:30:00.000Z' })
  @IsOptional()
  @IsDateString()
  at?: string;
}

export type AvailabilityReasonCode =
  | 'AVAILABLE'
  | 'ITEM_INACTIVE'
  | 'CATEGORY_INACTIVE'
  | 'NOT_IN_OUTLET_MENU'
  | 'OUTLET_CATEGORY_DISABLED'
  | 'OUTLET_MENU_DISABLED'
  | 'OUTLET_MENU_UNAVAILABLE'
  | 'CHANNEL_INACTIVE'
  | 'CHANNEL_UNAVAILABLE'
  | 'BUSINESS_MANUAL_OFF'
  | 'BUSINESS_SOLD_OUT'
  | 'OUTLET_MANUAL_OFF'
  | 'OUTLET_SOLD_OUT'
  | 'INVENTORY_SOLD_OUT'
  | 'OUTSIDE_SCHEDULE_WINDOW';

export class MenuAvailabilityStateDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  businessId!: string;

  @ApiPropertyOptional({ nullable: true })
  outletId!: string | null;

  @ApiProperty()
  menuItemId!: string;

  @ApiProperty()
  isManuallyEnabled!: boolean;

  @ApiProperty({ enum: MenuStockStatus })
  stockStatus!: MenuStockStatus;

  @ApiPropertyOptional({ nullable: true })
  unavailableReason!: string | null;

  @ApiProperty()
  updatedAt!: Date;
}

export class ItemAvailabilityEvaluationResponseDto {
  @ApiProperty()
  menuItemId!: string;

  @ApiPropertyOptional({ nullable: true })
  outletId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  channelId!: string | null;

  @ApiProperty()
  isAvailable!: boolean;

  @ApiProperty()
  reasonCode!: AvailabilityReasonCode;

  @ApiPropertyOptional({ nullable: true })
  reasonMessage!: string | null;

  @ApiProperty()
  evaluatedAt!: Date;

  @ApiProperty()
  evaluatedTimezone!: string;

  @ApiPropertyOptional({ nullable: true, type: MenuAvailabilityStateDto })
  businessOverride!: MenuAvailabilityStateDto | null;

  @ApiPropertyOptional({ nullable: true, type: MenuAvailabilityStateDto })
  outletOverride!: MenuAvailabilityStateDto | null;

  @ApiProperty({ type: Object })
  inventoryHook!: {
    available: boolean;
    stockStatus: string;
    source: string;
    note?: string;
  };
}
