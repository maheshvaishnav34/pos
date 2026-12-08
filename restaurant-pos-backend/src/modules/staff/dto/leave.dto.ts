import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { trimString, trimUppercase } from '../../../common/utils/query.util.js';

export class CreateLeaveRequestDto {
  @ApiProperty({ example: '2026-12-05' })
  @IsDateString()
  fromDate!: string;

  @ApiProperty({ example: '2026-12-07' })
  @IsDateString()
  toDate!: string;

  @ApiProperty({ example: 'CASUAL' })
  @Transform(trimUppercase)
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  leaveType!: string;

  @ApiProperty({ example: 'Family event out of town' })
  @Transform(trimString)
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class ReviewLeaveRequestDto {
  @ApiPropertyOptional({ example: 'Approved by manager' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  approvalNotes?: string;
}
