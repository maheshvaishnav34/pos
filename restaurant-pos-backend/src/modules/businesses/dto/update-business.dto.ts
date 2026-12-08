import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { trimLowercase, trimString, trimUppercase } from '../../../common/utils/query.util.js';

export class UpdateBusinessDto {
  @ApiPropertyOptional({ example: 'Spice Garden Hospitality' })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  businessName?: string;

  @ApiPropertyOptional({ example: 'Spice Garden Hospitality Pvt. Ltd.', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  legalName?: string | null;

  @ApiPropertyOptional({ example: 'SPICE_GARDEN_V2' })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimUppercase)
  @IsString()
  @Matches(/^[A-Z0-9][A-Z0-9_-]{1,63}$/, {
    message:
      'businessCode must be 2-64 characters using uppercase letters, numbers, underscores, or hyphens',
  })
  businessCode?: string;

  @ApiPropertyOptional({ example: 'FINE_DINING', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(64)
  businessType?: string | null;

  @ApiPropertyOptional({ example: 'contact@spicegarden.in', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimLowercase)
  @IsEmail()
  @MaxLength(255)
  email?: string | null;

  @ApiPropertyOptional({ example: '+919876543210', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @ApiPropertyOptional({ example: 'https://spicegarden.in', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @Matches(/^https?:\/\/[^\s/$.?#].[^\s]*$/i, {
    message: 'website must be a valid HTTP or HTTPS URL',
  })
  @MaxLength(255)
  website?: string | null;

  @ApiPropertyOptional({ example: 'https://cdn.spicegarden.in/logo.png', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  logo?: string | null;

  @ApiPropertyOptional({ example: '42 MG Road, Indiranagar', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(300)
  address?: string | null;

  @ApiPropertyOptional({ example: 'Bengaluru', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  city?: string | null;

  @ApiPropertyOptional({ example: 'Karnataka', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  state?: string | null;

  @ApiPropertyOptional({ example: 'India', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  country?: string | null;

  @ApiPropertyOptional({ example: '560038', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(30)
  postalCode?: string | null;

  @ApiPropertyOptional({ example: '29ABCDE1234F1Z5', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  taxRegistrationNumber?: string | null;
}
