import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { trimString } from '../../../common/utils/query.util.js';

export class OrderItemModifierInputDto {
  @ApiProperty({ example: '77777777-7777-4777-8777-777777777777' })
  @IsUUID()
  modifierOptionId!: string;

  @ApiPropertyOptional({ example: 1, default: 1, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  quantity?: number;
}

export class AddOrderItemDto {
  @ApiProperty({ example: '55555555-5555-4555-8555-555555555555' })
  @IsUUID()
  menuItemId!: string;

  @ApiPropertyOptional({ example: '66666666-6666-4666-8666-666666666666' })
  @IsOptional()
  @IsUUID()
  variantId?: string;

  @ApiProperty({ example: 2, minimum: 1, maximum: 500 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  quantity!: number;

  @ApiPropertyOptional({ example: 'Less spicy, extra butter' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  notes?: string;

  @ApiPropertyOptional({ type: [OrderItemModifierInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderItemModifierInputDto)
  modifiers?: OrderItemModifierInputDto[];
}
