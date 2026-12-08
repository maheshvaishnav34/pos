import {
  IsEnum,
  IsOptional,
  IsString,
  IsNumber,
  Min,
  IsUUID,
  IsDateString,
  ValidateNested,
  ArrayMinSize,
  IsArray,
} from 'class-validator';
import { Type } from 'class-transformer';
import { IngredientUnit, QualityStatus } from '../../../generated/prisma/client.js';

export class CreatePurchaseOrderItemDto {
  @IsUUID()
  ingredientId!: string;

  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  @Type(() => Number)
  orderedQty!: number;

  @IsEnum(IngredientUnit)
  unit!: IngredientUnit;

  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Type(() => Number)
  unitCost!: number;
}

export class CreatePurchaseOrderDto {
  @IsUUID()
  supplierId!: string;

  @IsOptional()
  @IsDateString()
  expectedDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreatePurchaseOrderItemDto)
  items!: CreatePurchaseOrderItemDto[];
}

export class UpdatePurchaseOrderDto {
  @IsOptional()
  @IsDateString()
  expectedDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CancelPurchaseOrderDto {
  @IsString()
  cancelReason!: string;
}

export class ListPurchaseOrdersQueryDto {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  limit?: number;
}

// GRN DTOs
export class CreateGrnItemDto {
  @IsUUID()
  purchaseOrderItemId!: string;

  @IsUUID()
  ingredientId!: string;

  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Type(() => Number)
  receivedQty!: number;

  @IsEnum(IngredientUnit)
  unit!: IngredientUnit;

  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Type(() => Number)
  unitCost!: number;

  @IsOptional()
  @IsString()
  batchNumber?: string;

  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @IsEnum(QualityStatus)
  qualityStatus!: QualityStatus;

  @IsOptional()
  @IsString()
  rejectionReason?: string;
}

export class CreateGrnDto {
  @IsUUID()
  purchaseOrderId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateGrnItemDto)
  items!: CreateGrnItemDto[];

  @IsOptional()
  @IsString()
  notes?: string;
}

export class ListGrnQueryDto {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsUUID()
  purchaseOrderId?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  limit?: number;
}
