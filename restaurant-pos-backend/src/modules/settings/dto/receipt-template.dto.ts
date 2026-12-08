import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateReceiptTemplateDto {
  @ApiProperty({ example: 'Main Counter Thermal Receipt' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  templateName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  headerLine1?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  headerLine2?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  headerLine3?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  footerLine1?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  footerLine2?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showGstin?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showLoyaltyBalance?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showFeedbackQr?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showOrderNumber?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  logoUrl?: string;

  @ApiPropertyOptional({ default: 80 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(40)
  @Max(120)
  thermoPrinterWidth?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class UpdateReceiptTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  templateName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  headerLine1?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  headerLine2?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  headerLine3?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  footerLine1?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  footerLine2?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showGstin?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showLoyaltyBalance?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showFeedbackQr?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showOrderNumber?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  logoUrl?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(40)
  @Max(120)
  thermoPrinterWidth?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
