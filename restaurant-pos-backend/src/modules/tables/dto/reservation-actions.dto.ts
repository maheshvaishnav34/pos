import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { parseOptionalBooleanQuery, trimString } from '../../../common/utils/query.util.js';
import { ReservationStatus, TableStatus } from '../../../generated/prisma/enums.js';

const ISO_DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class SeatReservationDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  tableId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  assignedCaptainId?: string;
}

export class CompleteReservationDto {
  @ApiPropertyOptional({
    enum: [TableStatus.CLEANING, TableStatus.AVAILABLE],
    default: TableStatus.CLEANING,
  })
  @IsOptional()
  @IsIn([TableStatus.CLEANING, TableStatus.AVAILABLE])
  nextTableStatus?: 'CLEANING' | 'AVAILABLE';
}

export class CancelReservationDto {
  @ApiPropertyOptional({ example: 'Guest called to reschedule' })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(300)
  cancelReason?: string;
}

export class ListReservationsQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ example: '2026-12-01', description: 'UTC/local calendar date YYYY-MM-DD' })
  @IsOptional()
  @Matches(ISO_DATE_ONLY_REGEX, { message: 'date must use YYYY-MM-DD format' })
  date?: string;

  @ApiPropertyOptional({ example: '2026-12-01T00:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ example: '2026-12-01T23:59:59.999Z' })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ enum: ReservationStatus })
  @IsOptional()
  @IsEnum(ReservationStatus)
  status?: ReservationStatus;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  tableId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  sectionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(parseOptionalBooleanQuery)
  @IsBoolean()
  waitlistOnly?: boolean;

  @ApiPropertyOptional({ description: 'Search by guestName, guestPhone, or guestEmail' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
