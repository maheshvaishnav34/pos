import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { trimString, trimUppercase } from '../../../common/utils/query.util.js';
import { OrderType, TaxMode } from '../../../generated/prisma/enums.js';
import {
  IsNonNegativeMoney,
  normalizeMoneyTransform,
} from '../../menu/pricing/decimal-money.util.js';
import { AddOrderItemDto } from './add-order-item.dto.js';

export class CreateOrderDto {
  @ApiProperty({ enum: OrderType, example: OrderType.DINE_IN })
  @IsEnum(OrderType)
  orderType!: OrderType;

  @ApiPropertyOptional({ enum: TaxMode, example: TaxMode.EXCLUSIVE })
  @IsOptional()
  @IsEnum(TaxMode)
  taxMode?: TaxMode;

  @ApiPropertyOptional({ example: '44444444-4444-4444-8444-444444444444' })
  @IsOptional()
  @IsUUID()
  tableId?: string;

  @ApiPropertyOptional({ example: '33333333-3333-4333-8333-333333333333' })
  @IsOptional()
  @IsUUID()
  sectionId?: string;

  @ApiPropertyOptional({ example: '88888888-8888-4888-8888-888888888888' })
  @IsOptional()
  @IsUUID()
  channelId?: string;

  @ApiPropertyOptional({ example: '99999999-9999-4999-8999-999999999999' })
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @ApiPropertyOptional({ example: 'Ananya Verma' })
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

  @ApiPropertyOptional({ example: 4, minimum: 1, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  guestCount?: number;

  @ApiPropertyOptional({
    example: { line1: '100 Feet Road', city: 'Bengaluru', pincode: '560038' },
  })
  @IsOptional()
  @IsObject()
  deliveryAddress?: Record<string, unknown>;

  @ApiPropertyOptional({ example: '40.00', default: '0.00' })
  @IsOptional()
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  deliveryFee?: string;

  @ApiPropertyOptional({ example: 'SWIGGY-1094823' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  aggregatorOrderId?: string;

  @ApiPropertyOptional({ example: 'SWIGGY' })
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @MaxLength(64)
  aggregatorPlatform?: string;

  @ApiPropertyOptional({ example: 'Serve starters first' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @ApiPropertyOptional({ example: 'VIP guest table' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(1000)
  internalNotes?: string;

  @ApiPropertyOptional({ example: '99999999-9999-4999-8999-999999999999' })
  @IsOptional()
  @IsUUID()
  assignedCaptainId?: string;

  @ApiPropertyOptional({ example: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' })
  @IsOptional()
  @IsUUID()
  cashierId?: string;

  @ApiPropertyOptional({ type: [AddOrderItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AddOrderItemDto)
  items?: AddOrderItemDto[];
}
