import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class ListOnlineOrdersQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  platform?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deliveryStatus?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class AcceptOnlineOrderDto {
  @ApiPropertyOptional({ default: 25 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(180)
  prepMinutes?: number = 25;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  aggregatorCommissionPercent?: string;
}

export class RejectOnlineOrderDto {
  @ApiProperty()
  @IsString()
  @MaxLength(300)
  reason!: string;
}

export class UpdateDeliveryStatusDto {
  @ApiProperty({
    enum: [
      'PENDING_ACCEPT',
      'ACCEPTED',
      'PREPARING',
      'READY_FOR_PICKUP',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
      'CANCELLED',
    ],
  })
  @IsString()
  @MaxLength(32)
  deliveryStatus!: string;
}

export class ReconciliationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  platform?: string;
}

export class CreateAggregatorPayoutDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  outletId?: string;

  @ApiProperty()
  @IsString()
  @MaxLength(64)
  platform!: string;

  @ApiProperty()
  @IsDateString()
  periodStart!: string;

  @ApiProperty()
  @IsDateString()
  periodEnd!: string;

  @ApiProperty()
  @IsNumberString()
  grossSales!: string;

  @ApiProperty()
  @IsNumberString()
  commissionTotal!: string;

  @ApiPropertyOptional({ default: '0.00' })
  @IsOptional()
  @IsNumberString()
  discountFunded?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  payoutReference?: string;

  @ApiPropertyOptional({ default: 'SETTLED' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  status?: string = 'SETTLED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
