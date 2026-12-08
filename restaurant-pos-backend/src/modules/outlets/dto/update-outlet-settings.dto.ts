import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsObject,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { trimLowercase, trimString, trimUppercase } from '../../../common/utils/query.util.js';
import { IsIanaTimezone } from '../../../common/validators/timezone.validator.js';
import { OutletOperationalStatus } from '../../../generated/prisma/enums.js';

export class UpdateOutletSettingsDto {
  @ApiPropertyOptional({ example: 'indiranagar@spicegarden.in', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimLowercase)
  @IsEmail()
  @MaxLength(255)
  contactEmail?: string | null;

  @ApiPropertyOptional({ example: '+918041234567', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(30)
  contactPhone?: string | null;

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

  @ApiPropertyOptional({ example: 'Asia/Kolkata' })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimString)
  @IsIanaTimezone()
  timezone?: string;

  @ApiPropertyOptional({ example: '29ABCDE1234F1Z5', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimUppercase)
  @IsString()
  @Matches(/^[A-Z0-9-]{5,32}$/, {
    message: 'gstin must be 5-32 uppercase alphanumeric or hyphen characters',
  })
  gstin?: string | null;

  @ApiPropertyOptional({
    example: 'Thank you for dining with Spice Garden! Visit again.',
    nullable: true,
  })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  receiptFooter?: string | null;

  @ApiPropertyOptional({
    enum: OutletOperationalStatus,
    example: OutletOperationalStatus.OPEN,
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(OutletOperationalStatus)
  operationalStatus?: OutletOperationalStatus;

  @ApiPropertyOptional({
    example: { autoPrintKot: true, allowTakeaway: true, defaultTaxInclusive: false },
    nullable: true,
  })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsObject()
  preferences?: Record<string, unknown> | null;
}
