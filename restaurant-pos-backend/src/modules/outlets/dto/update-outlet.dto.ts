import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { trimLowercase, trimString, trimUppercase } from '../../../common/utils/query.util.js';
import { IsIanaTimezone } from '../../../common/validators/timezone.validator.js';

export class UpdateOutletDto {
  @ApiPropertyOptional({ example: 'Spice Garden - Indiranagar Flagship' })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  outletName?: string;

  @ApiPropertyOptional({ example: 'SG_IND_02' })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimUppercase)
  @IsString()
  @Matches(/^[A-Z0-9][A-Z0-9_-]{1,63}$/, {
    message:
      'outletCode must be 2-64 characters using uppercase letters, numbers, underscores, or hyphens',
  })
  outletCode?: string;

  @ApiPropertyOptional({ example: 'CLOUD_KITCHEN', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(64)
  outletType?: string | null;

  @ApiPropertyOptional({ example: 'indiranagar@spicegarden.in', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimLowercase)
  @IsEmail()
  @MaxLength(255)
  email?: string | null;

  @ApiPropertyOptional({ example: '+918041234567', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @ApiPropertyOptional({ example: '100 Feet Road, Indiranagar', nullable: true })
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
  @Transform(trimUppercase)
  @IsString()
  @Matches(/^[A-Z0-9-]{5,32}$/, {
    message: 'gstin must be 5-32 uppercase alphanumeric or hyphen characters',
  })
  gstin?: string | null;

  @ApiPropertyOptional({ example: '09:00', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'openingTime must be in 24-hour HH:MM format (e.g., 09:00)',
  })
  openingTime?: string | null;

  @ApiPropertyOptional({ example: '23:00', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'closingTime must be in 24-hour HH:MM format (e.g., 23:00)',
  })
  closingTime?: string | null;

  @ApiPropertyOptional({ example: 'Asia/Kolkata', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsIanaTimezone()
  timezone?: string | null;
}
