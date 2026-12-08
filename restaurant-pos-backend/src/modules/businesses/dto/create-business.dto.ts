import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { trimLowercase, trimString, trimUppercase } from '../../../common/utils/query.util.js';

export class CreateBusinessDto {
  @ApiProperty({ example: 'Spice Garden Hospitality' })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  businessName!: string;

  @ApiPropertyOptional({ example: 'Spice Garden Hospitality Pvt. Ltd.' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  legalName?: string;

  @ApiProperty({
    example: 'SPICE_GARDEN',
    description:
      'Unique business code (2-64 uppercase alphanumeric characters, hyphens, underscores)',
  })
  @Transform(trimUppercase)
  @IsString()
  @Matches(/^[A-Z0-9][A-Z0-9_-]{1,63}$/, {
    message:
      'businessCode must be 2-64 characters using uppercase letters, numbers, underscores, or hyphens',
  })
  businessCode!: string;

  @ApiPropertyOptional({ example: 'RESTAURANT' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(64)
  businessType?: string;

  @ApiPropertyOptional({ example: 'contact@spicegarden.in' })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional({ example: '+919876543210' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({ example: 'https://spicegarden.in' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Matches(/^https?:\/\/[^\s/$.?#].[^\s]*$/i, {
    message: 'website must be a valid HTTP or HTTPS URL',
  })
  @MaxLength(255)
  website?: string;

  @ApiPropertyOptional({ example: 'https://cdn.spicegarden.in/logo.png' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  logo?: string;

  @ApiPropertyOptional({ example: '42 MG Road, Indiranagar' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(300)
  address?: string;

  @ApiPropertyOptional({ example: 'Bengaluru' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({ example: 'Karnataka' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  state?: string;

  @ApiPropertyOptional({ example: 'India' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  country?: string;

  @ApiPropertyOptional({ example: '560038' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(30)
  postalCode?: string;

  @ApiPropertyOptional({ example: '29ABCDE1234F1Z5' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  taxRegistrationNumber?: string;
}
