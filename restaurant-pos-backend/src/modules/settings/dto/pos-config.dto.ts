import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { OrderRoundingMethod, OrderType, TaxMode } from '../../../generated/prisma/enums.js';

export class UpdatePosConfigDto {
  @ApiPropertyOptional({ enum: OrderType })
  @IsOptional()
  @IsEnum(OrderType)
  defaultOrderType?: OrderType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoConfirmOrders?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoSendKot?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  kotPrintEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  receiptPrintEnabled?: boolean;

  @ApiPropertyOptional({ example: '15.00', description: 'Max cashier discount % without override' })
  @IsOptional()
  @IsString()
  @Matches(/^\d+(\.\d{1,2})?$/)
  discountLimit?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  voidRequiresManagerPin?: boolean;

  @ApiPropertyOptional({ enum: TaxMode })
  @IsOptional()
  @IsEnum(TaxMode)
  taxMode?: TaxMode;

  @ApiPropertyOptional({ example: '5.00' })
  @IsOptional()
  @IsString()
  @Matches(/^\d+(\.\d{1,2})?$/)
  serviceChargePercent?: string;

  @ApiPropertyOptional({ enum: OrderRoundingMethod })
  @IsOptional()
  @IsEnum(OrderRoundingMethod)
  roundingMethod?: OrderRoundingMethod;

  @ApiPropertyOptional({ example: 'ORD' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  orderNumberPrefix?: string;

  @ApiPropertyOptional({ example: 'INV' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  invoiceNumberPrefix?: string;

  @ApiPropertyOptional({ example: 'INR' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string;

  @ApiPropertyOptional({ example: 'en-IN' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  locale?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsObject()
  preferences?: Record<string, unknown> | null;
}
