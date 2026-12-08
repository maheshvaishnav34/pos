import { ApiPropertyOptional } from '@nestjs/swagger';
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

export class UpdateReservationDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsUUID('4')
  tableId?: string | null;

  @ApiPropertyOptional({ example: 'Ananya Verma' })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  guestName?: string;

  @ApiPropertyOptional({ example: '+919876543210' })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimString)
  @IsString()
  @MinLength(5)
  @MaxLength(30)
  guestPhone?: string;

  @ApiPropertyOptional({ example: 'ananya@example.com', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsEmail()
  @MaxLength(255)
  guestEmail?: string | null;

  @ApiPropertyOptional({ example: 5, minimum: 1, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  partySize?: number;

  @ApiPropertyOptional({ example: '2026-12-01T20:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @ApiPropertyOptional({ example: 90, minimum: 15, maximum: 480 })
  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(480)
  expectedDurationMinutes?: number;

  @ApiPropertyOptional({ example: '500.00', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(normalizeMoneyInput)
  @IsString()
  @Matches(MONEY_STRING_REGEX, {
    message: 'depositAmount must be a non-negative decimal with up to 2 decimal places',
  })
  depositAmount?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  depositPaid?: boolean;

  @ApiPropertyOptional({ nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  specialRequest?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  internalNotes?: string | null;

  @ApiPropertyOptional({ example: 2, minimum: 1, maximum: 10000, nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsInt()
  @Min(1)
  @Max(10000)
  waitlistPosition?: number | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsUUID('4')
  assignedCaptainId?: string | null;
}
