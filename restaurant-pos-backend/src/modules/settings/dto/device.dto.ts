import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { DeviceType } from '../../../generated/prisma/enums.js';

export class RegisterDeviceDto {
  @ApiProperty({ enum: DeviceType })
  @IsEnum(DeviceType)
  deviceType!: DeviceType;

  @ApiProperty({ example: 'Main Billing Counter POS' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  deviceName!: string;

  @ApiProperty({ example: 'POS-TERM-01' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  deviceCode!: string;

  @ApiPropertyOptional({ example: '192.168.1.50' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  ipAddress?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  macAddress?: string;

  @ApiPropertyOptional({ example: 'THERMAL_NETWORK' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  printerType?: string;

  @ApiPropertyOptional({ example: 80 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(40)
  @Max(120)
  printerWidth?: number;

  @ApiPropertyOptional({ example: '192.168.1.100:9100' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  printerIpPort?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateDeviceDto {
  @ApiPropertyOptional({ enum: DeviceType })
  @IsOptional()
  @IsEnum(DeviceType)
  deviceType?: DeviceType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  deviceName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  ipAddress?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  macAddress?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  printerType?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(40)
  @Max(120)
  printerWidth?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  printerIpPort?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
