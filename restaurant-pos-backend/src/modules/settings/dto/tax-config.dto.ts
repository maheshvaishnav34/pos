import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export const TAX_APPLICABLE_SCOPES = ['ALL', 'FOOD', 'BEVERAGES', 'ALCOHOL'] as const;

export class CreateTaxConfigDto {
  @ApiProperty({ example: 'CGST' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  taxLabel!: string;

  @ApiProperty({ example: '9.00' })
  @IsString()
  @Matches(/^\d+(\.\d{1,2})?$/)
  rate!: string;

  @ApiPropertyOptional({ enum: TAX_APPLICABLE_SCOPES, default: 'ALL' })
  @IsOptional()
  @IsString()
  @IsIn(TAX_APPLICABLE_SCOPES)
  applicableTo?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isCompound?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateTaxConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  taxLabel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^\d+(\.\d{1,2})?$/)
  rate?: string;

  @ApiPropertyOptional({ enum: TAX_APPLICABLE_SCOPES })
  @IsOptional()
  @IsString()
  @IsIn(TAX_APPLICABLE_SCOPES)
  applicableTo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isCompound?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ListTaxConfigQueryDto {
  @ApiPropertyOptional({ enum: TAX_APPLICABLE_SCOPES })
  @IsOptional()
  @IsString()
  @IsIn(TAX_APPLICABLE_SCOPES)
  applicableTo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  isActive?: boolean;
}
