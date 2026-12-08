import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { trimString, trimUppercase } from '../../../common/utils/query.util.js';

export class CreateStationDto {
  @ApiProperty({ example: 'Tandoor & Grill' })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiProperty({ example: 'TANDOOR' })
  @Transform(trimUppercase)
  @IsString()
  @Matches(/^[A-Z0-9_-]{2,64}$/, {
    message: 'code must be 2-64 uppercase alphanumeric, underscore, or hyphen characters',
  })
  code!: string;

  @ApiPropertyOptional({
    type: [String],
    example: ['55555555-5555-4555-8555-555555555555'],
    description: 'MenuCategory UUIDs whose items automatically route to this station',
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  itemCategories?: string[];

  @ApiPropertyOptional({ example: true, default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ example: 1, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9999)
  sortOrder?: number;
}
