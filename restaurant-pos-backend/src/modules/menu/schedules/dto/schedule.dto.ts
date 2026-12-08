import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { parseOptionalBooleanQuery, trimString } from '../../../../common/utils/query.util.js';
import { MenuDayOfWeek, MenuScheduleType } from '../../../../generated/prisma/enums.js';
import { IsNonNegativeMoney, normalizeMoneyTransform } from '../../pricing/decimal-money.util.js';

export const HH_MM_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreateMenuScheduleDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  businessId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  outletId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  categoryId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  menuItemId?: string;

  @ApiProperty({ example: 'Breakfast Window' })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ enum: MenuScheduleType, default: MenuScheduleType.AVAILABILITY })
  @IsOptional()
  @IsEnum(MenuScheduleType)
  scheduleType?: MenuScheduleType;

  @ApiProperty({ enum: MenuDayOfWeek, isArray: true, example: ['MONDAY', 'TUESDAY'] })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsEnum(MenuDayOfWeek, { each: true })
  daysOfWeek!: MenuDayOfWeek[];

  @ApiProperty({ example: '07:00', description: 'Start time in 24-hour HH:MM format' })
  @Transform(trimString)
  @IsString()
  @Matches(HH_MM_PATTERN, { message: 'startTime must be in 24-hour HH:MM format' })
  startTime!: string;

  @ApiProperty({
    example: '11:00',
    description: 'End time in 24-hour HH:MM format (endTime < startTime represents overnight)',
  })
  @Transform(trimString)
  @IsString()
  @Matches(HH_MM_PATTERN, { message: 'endTime must be in 24-hour HH:MM format' })
  endTime!: string;

  @ApiPropertyOptional({ example: '2026-01-01T00:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  validFrom?: string;

  @ApiPropertyOptional({ example: '2026-12-31T23:59:59.000Z' })
  @IsOptional()
  @IsDateString()
  validTo?: string;

  @ApiPropertyOptional({
    example: '199.00',
    description: 'Required for PRICING schedules; omitted for AVAILABILITY schedules',
  })
  @ValidateIf((obj: CreateMenuScheduleDto) => obj.scheduleType === MenuScheduleType.PRICING)
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  overridePrice?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateMenuScheduleDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID('4')
  outletId?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID('4')
  categoryId?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID('4')
  menuItemId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ enum: MenuDayOfWeek, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsEnum(MenuDayOfWeek, { each: true })
  daysOfWeek?: MenuDayOfWeek[];

  @ApiPropertyOptional({ example: '07:00' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Matches(HH_MM_PATTERN, { message: 'startTime must be in 24-hour HH:MM format' })
  startTime?: string;

  @ApiPropertyOptional({ example: '11:00' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Matches(HH_MM_PATTERN, { message: 'endTime must be in 24-hour HH:MM format' })
  endTime?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsDateString()
  validFrom?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsDateString()
  validTo?: string | null;

  @ApiPropertyOptional({ example: '199.00', nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  overridePrice?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ListMenuSchedulesQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  businessId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  outletId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  categoryId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  menuItemId?: string;

  @ApiPropertyOptional({ enum: MenuScheduleType })
  @IsOptional()
  @IsEnum(MenuScheduleType)
  scheduleType?: MenuScheduleType;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Transform(parseOptionalBooleanQuery)
  @IsBoolean()
  isActive?: boolean;
}

export class MenuScheduleResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  businessId!: string;

  @ApiPropertyOptional({ nullable: true })
  outletId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  categoryId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  menuItemId!: string | null;

  @ApiProperty()
  name!: string;

  @ApiProperty({ enum: MenuScheduleType })
  scheduleType!: MenuScheduleType;

  @ApiProperty({ enum: MenuDayOfWeek, isArray: true })
  daysOfWeek!: MenuDayOfWeek[];

  @ApiProperty()
  startTime!: string;

  @ApiProperty()
  endTime!: string;

  @ApiProperty()
  isOvernight!: boolean;

  @ApiPropertyOptional({ nullable: true })
  validFrom!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  validTo!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  overridePrice!: string | null;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
