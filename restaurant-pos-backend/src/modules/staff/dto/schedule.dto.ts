import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { trimString } from '../../../common/utils/query.util.js';
import { DayOfWeek, ShiftType } from '../../../generated/prisma/enums.js';

export class CreateWorkScheduleDto {
  @ApiProperty({ example: 'Morning Floor Shift' })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ enum: ShiftType, example: ShiftType.MORNING })
  @IsEnum(ShiftType)
  shiftType!: ShiftType;

  @ApiProperty({ example: '09:00' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'startTime must be formatted as HH:MM' })
  startTime!: string;

  @ApiProperty({ example: '17:30' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'endTime must be formatted as HH:MM' })
  endTime!: string;

  @ApiPropertyOptional({ default: 30, example: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(240)
  breakDurationMinutes?: number;

  @ApiProperty({ enum: DayOfWeek, isArray: true, example: [DayOfWeek.MONDAY, DayOfWeek.TUESDAY] })
  @IsArray()
  @ArrayMinSize(1)
  @IsEnum(DayOfWeek, { each: true })
  daysOfWeek!: DayOfWeek[];
}
