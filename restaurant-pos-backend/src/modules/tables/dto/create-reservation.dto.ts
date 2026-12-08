import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { trimString } from '../../../common/utils/query.util.js';

const MONEY_STRING_REGEX = /^\d+(\.\d{1,2})?$/;

function normalizeMoneyInput({ value }: { value: unknown }): unknown {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value.toFixed(2);
  }
  return typeof value === 'string' ? value.trim() : value;
}

export class CreateReservationDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  tableId?: string;

  @ApiProperty({ example: 'Ananya Verma' })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  guestName!: string;

  @ApiProperty({ example: '+919876543210' })
  @Transform(trimString)
  @IsString()
  @MinLength(5)
  @MaxLength(30)
  guestPhone!: string;

  @ApiPropertyOptional({ example: 'ananya@example.com' })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsEmail()
  @MaxLength(255)
  guestEmail?: string;

  @ApiProperty({ example: 4, minimum: 1, maximum: 100 })
  @IsInt()
  @Min(1)
  @Max(100)
  partySize!: number;

  @ApiProperty({ example: '2026-12-01T19:30:00.000Z' })
  @IsDateString()
  scheduledAt!: string;

  @ApiPropertyOptional({ example: 90, minimum: 15, maximum: 480, default: 90 })
  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(480)
  expectedDurationMinutes?: number;

  @ApiPropertyOptional({ example: '500.00' })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(normalizeMoneyInput)
  @IsString()
  @Matches(MONEY_STRING_REGEX, {
    message: 'depositAmount must be a non-negative decimal with up to 2 decimal places',
  })
  depositAmount?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  depositPaid?: boolean;

  @ApiPropertyOptional({ example: 'Corner table preferred, birthday cake' })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  specialRequest?: string;

  @ApiPropertyOptional({ example: 'VIP regular guest' })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  internalNotes?: string;

  @ApiPropertyOptional({ example: 1, minimum: 1, maximum: 10000 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000)
  waitlistPosition?: number;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  assignedCaptainId?: string;
}
