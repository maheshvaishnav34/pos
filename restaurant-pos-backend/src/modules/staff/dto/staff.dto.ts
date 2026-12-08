import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { trimString, trimUppercase } from '../../../common/utils/query.util.js';
import { EmploymentType } from '../../../generated/prisma/enums.js';
import {
  IsNonNegativeMoney,
  normalizeMoneyTransform,
} from '../../menu/pricing/decimal-money.util.js';

export class CreateStaffProfileDto {
  @ApiProperty({ example: '11111111-1111-4111-8111-111111111111' })
  @IsUUID()
  userId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  workScheduleId?: string;

  @ApiProperty({ example: 'EMP-001' })
  @Transform(trimUppercase)
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  employeeCode!: string;

  @ApiProperty({ example: 'Senior Captain' })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  designation!: string;

  @ApiPropertyOptional({ example: 'Floor Operations' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  department?: string;

  @ApiPropertyOptional({ enum: EmploymentType, default: EmploymentType.FULL_TIME })
  @IsOptional()
  @IsEnum(EmploymentType)
  employmentType?: EmploymentType;

  @ApiProperty({ example: '2026-01-15' })
  @IsDateString()
  joiningDate!: string;

  @ApiPropertyOptional({ example: 'Priya Sharma' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  emergencyContactName?: string;

  @ApiPropertyOptional({ example: '+919876543210' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(30)
  emergencyContactPhone?: string;

  @ApiPropertyOptional({ example: '123456789012' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(64)
  bankAccountNumber?: string;

  @ApiPropertyOptional({ example: 'HDFC0001234' })
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @MaxLength(32)
  ifscCode?: string;

  @ApiPropertyOptional({ example: 'ABCDE1234F' })
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @MaxLength(32)
  panNumber?: string;

  @ApiPropertyOptional({ example: '4321' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Length(4, 4)
  aadhaarLast4?: string;

  @ApiPropertyOptional({ example: '35000.00' })
  @IsOptional()
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  monthlySalary?: string;

  @ApiPropertyOptional({ example: '250.00' })
  @IsOptional()
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  hourlyRate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpdateStaffProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  workScheduleId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  designation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  department?: string;

  @ApiPropertyOptional({ enum: EmploymentType })
  @IsOptional()
  @IsEnum(EmploymentType)
  employmentType?: EmploymentType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  relievingDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  emergencyContactName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(30)
  emergencyContactPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(64)
  bankAccountNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @MaxLength(32)
  ifscCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @MaxLength(32)
  panNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Length(4, 4)
  aadhaarLast4?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  monthlySalary?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  hourlyRate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class ListStaffQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
