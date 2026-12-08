import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { trimLowercase, trimString, trimUppercase } from '../../../common/utils/query.util.js';
import { IsIanaTimezone } from '../../../common/validators/timezone.validator.js';

export class CreateOutletDto {
  @ApiProperty({ example: 'Spice Garden - Indiranagar' })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  outletName!: string;

  @ApiProperty({
    example: 'SG_IND_01',
    description: 'Outlet code unique within its business (2-64 uppercase chars)',
  })
  @Transform(trimUppercase)
  @IsString()
  @Matches(/^[A-Z0-9][A-Z0-9_-]{1,63}$/, {
    message:
      'outletCode must be 2-64 characters using uppercase letters, numbers, underscores, or hyphens',
  })
  outletCode!: string;

  @ApiPropertyOptional({ example: 'DINE_IN' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(64)
  outletType?: string;

  @ApiPropertyOptional({ example: 'indiranagar@spicegarden.in' })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional({ example: '+918041234567' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({ example: '100 Feet Road, Indiranagar' })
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
  @Transform(trimUppercase)
  @IsString()
  @Matches(/^[A-Z0-9-]{5,32}$/, {
    message: 'gstin must be 5-32 uppercase alphanumeric or hyphen characters',
  })
  gstin?: string;

  @ApiPropertyOptional({ example: '09:00', description: 'Opening time in 24-hour HH:MM format' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'openingTime must be in 24-hour HH:MM format (e.g., 09:00)',
  })
  openingTime?: string;

  @ApiPropertyOptional({ example: '23:00', description: 'Closing time in 24-hour HH:MM format' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'closingTime must be in 24-hour HH:MM format (e.g., 23:00)',
  })
  closingTime?: string;

  @ApiPropertyOptional({ example: 'Asia/Kolkata' })
  @IsOptional()
  @Transform(trimString)
  @IsIanaTimezone()
  timezone?: string;
}
