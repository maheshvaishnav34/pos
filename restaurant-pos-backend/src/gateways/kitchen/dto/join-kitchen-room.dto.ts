import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { trimString, trimUppercase } from '../../../common/utils/query.util.js';

export class JoinKitchenRoomDto {
  @IsUUID()
  outletId!: string;

  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @Matches(/^[A-Z0-9_-]{2,64}$/)
  stationCode?: string;

  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  deviceId!: string;
}

export class LeaveKitchenRoomDto {
  @IsUUID()
  outletId!: string;

  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @Matches(/^[A-Z0-9_-]{2,64}$/)
  stationCode?: string;
}
