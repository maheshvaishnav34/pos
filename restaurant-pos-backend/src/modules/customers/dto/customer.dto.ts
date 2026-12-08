import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { trimString, trimUppercase } from '../../../common/utils/query.util.js';
import { ConsentChannel, CustomerStatus } from '../../../generated/prisma/enums.js';

export class ConsentPreferenceInputDto {
  @ApiProperty({ enum: ConsentChannel, example: ConsentChannel.MARKETING })
  @IsEnum(ConsentChannel)
  channel!: ConsentChannel;

  @ApiProperty({ example: true })
  @IsBoolean()
  isGranted!: boolean;

  @ApiPropertyOptional({ example: 'POS_CHECKOUT' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(64)
  consentSource?: string;
}

export class CreateCustomerDto {
  @ApiProperty({ example: 'Aarav Mehta' })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  name!: string;

  @ApiProperty({ example: '+919876543210' })
  @Transform(trimString)
  @IsString()
  @MinLength(5)
  @MaxLength(30)
  phone!: string;

  @ApiPropertyOptional({ example: 'aarav@example.com' })
  @IsOptional()
  @Transform(trimString)
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional({ example: '1994-05-15' })
  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @ApiPropertyOptional({ example: '2022-11-20' })
  @IsOptional()
  @IsDateString()
  anniversary?: string;

  @ApiPropertyOptional({ example: '11111111-1111-4111-8111-111111111111' })
  @IsOptional()
  @IsUUID()
  referredById?: string;

  @ApiPropertyOptional({ example: 'REF-FRIEND1' })
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @MaxLength(32)
  referredByCode?: string;

  @ApiPropertyOptional({ example: 'Prefers window seating' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  notes?: string;

  @ApiPropertyOptional({ type: [ConsentPreferenceInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConsentPreferenceInputDto)
  consents?: ConsentPreferenceInputDto[];
}

export class UpdateCustomerDto {
  @ApiPropertyOptional({ example: 'Aarav R. Mehta' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional({ example: '+919876543211' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(5)
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({ example: 'aarav.updated@example.com' })
  @IsOptional()
  @Transform(trimString)
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional({ example: '1994-05-15' })
  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @ApiPropertyOptional({ example: '2022-11-20' })
  @IsOptional()
  @IsDateString()
  anniversary?: string;

  @ApiPropertyOptional({ enum: CustomerStatus })
  @IsOptional()
  @IsEnum(CustomerStatus)
  status?: CustomerStatus;

  @ApiPropertyOptional({ example: 'VIP regular' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpdateCustomerConsentsDto {
  @ApiProperty({ type: [ConsentPreferenceInputDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConsentPreferenceInputDto)
  consents!: ConsentPreferenceInputDto[];
}

export class ListCustomersQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: CustomerStatus })
  @IsOptional()
  @IsEnum(CustomerStatus)
  status?: CustomerStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  loyaltyTier?: string;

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
