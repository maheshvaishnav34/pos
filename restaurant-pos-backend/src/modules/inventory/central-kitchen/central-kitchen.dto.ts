import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { IngredientUnit, StockRequestStatus } from '../../../generated/prisma/client.js';

export class StockRequestItemInputDto {
  @ApiProperty()
  @IsUUID()
  ingredientId!: string;

  @ApiProperty()
  @IsNumberString()
  requestedQty!: string;

  @ApiPropertyOptional({ enum: IngredientUnit })
  @IsOptional()
  @IsEnum(IngredientUnit)
  unit?: IngredientUnit;
}

export class CreateStockRequestDto {
  @ApiProperty()
  @IsUUID()
  supplyingOutletId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @ApiProperty({ type: [StockRequestItemInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => StockRequestItemInputDto)
  items!: StockRequestItemInputDto[];
}

export class StockRequestQuantityItemDto {
  @ApiProperty()
  @IsUUID()
  itemId!: string;

  @ApiProperty()
  @IsNumberString()
  quantity!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  damagedQty?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  returnReason?: string;
}

export class ProcessStockRequestDto {
  @ApiPropertyOptional({ type: [StockRequestQuantityItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StockRequestQuantityItemDto)
  items?: StockRequestQuantityItemDto[];
}

export class ListStockRequestsQueryDto {
  @ApiPropertyOptional({ enum: StockRequestStatus })
  @IsOptional()
  @IsEnum(StockRequestStatus)
  status?: StockRequestStatus;

  @ApiPropertyOptional({ enum: ['INCOMING', 'OUTGOING'] })
  @IsOptional()
  @IsString()
  direction?: 'INCOMING' | 'OUTGOING';
}
