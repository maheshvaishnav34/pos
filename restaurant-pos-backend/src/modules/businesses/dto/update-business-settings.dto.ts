import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsObject, IsString, Matches, MaxLength, ValidateIf } from 'class-validator';
import { trimLowercase, trimString, trimUppercase } from '../../../common/utils/query.util.js';
import { IsIanaTimezone } from '../../../common/validators/timezone.validator.js';

export class UpdateBusinessSettingsDto {
  @ApiPropertyOptional({ example: 'Spice Garden', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  displayName?: string | null;

  @ApiPropertyOptional({ example: 'https://cdn.spicegarden.in/logo.png', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  logo?: string | null;

  @ApiPropertyOptional({ example: 'billing@spicegarden.in', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimLowercase)
  @IsEmail()
  @MaxLength(255)
  contactEmail?: string | null;

  @ApiPropertyOptional({ example: '+919876543210', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(30)
  contactPhone?: string | null;

  @ApiPropertyOptional({ example: 'https://spicegarden.in', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @Matches(/^https?:\/\/[^\s/$.?#].[^\s]*$/i, {
    message: 'website must be a valid HTTP or HTTPS URL',
  })
  @MaxLength(255)
  website?: string | null;

  @ApiPropertyOptional({ example: '42 MG Road, Indiranagar', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(300)
  registeredAddress?: string | null;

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

  @ApiPropertyOptional({ example: 'INR' })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimUppercase)
  @IsString()
  @Matches(/^[A-Z]{3}$/, {
    message: 'defaultCurrency must be a 3-letter ISO currency code (e.g., INR, USD)',
  })
  defaultCurrency?: string;

  @ApiPropertyOptional({ example: 'Asia/Kolkata' })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimString)
  @IsIanaTimezone()
  timezone?: string;

  @ApiPropertyOptional({ example: '29ABCDE1234F1Z5', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  taxRegistrationNumber?: string | null;

  @ApiPropertyOptional({ example: 'GSTIN', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(64)
  taxRegistrationLabel?: string | null;

  @ApiPropertyOptional({
    example: { fiscalYearStartMonth: 4, invoicePrefix: 'SG' },
    nullable: true,
  })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsObject()
  preferences?: Record<string, unknown> | null;
}
