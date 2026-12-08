import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { trimString, trimUppercase } from '../../../common/utils/query.util.js';
import { FeedbackRating, FeedbackStatus } from '../../../generated/prisma/enums.js';

export class CreateFeedbackDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  orderId?: string;

  @ApiProperty({ enum: FeedbackRating, example: FeedbackRating.FIVE })
  @IsEnum(FeedbackRating)
  rating!: FeedbackRating;

  @ApiPropertyOptional({ example: 'Great food and fast service!' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(1000)
  comment?: string;

  @ApiPropertyOptional({ example: 'QR', default: 'MANUAL' })
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @MaxLength(32)
  source?: string;
}

export class UpdateFeedbackDto {
  @ApiPropertyOptional({ enum: FeedbackStatus })
  @IsOptional()
  @IsEnum(FeedbackStatus)
  status?: FeedbackStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(1000)
  comment?: string;
}

export class RespondFeedbackDto {
  @ApiPropertyOptional({ enum: FeedbackStatus, example: FeedbackStatus.RESOLVED })
  @IsOptional()
  @IsEnum(FeedbackStatus)
  status?: FeedbackStatus;

  @ApiProperty({ example: 'Reached out to guest and issued complimentary voucher.' })
  @Transform(trimString)
  @IsString()
  @MaxLength(1000)
  responseNotes!: string;
}

export class ListFeedbackQueryDto {
  @ApiPropertyOptional({ enum: FeedbackStatus })
  @IsOptional()
  @IsEnum(FeedbackStatus)
  status?: FeedbackStatus;

  @ApiPropertyOptional({ enum: FeedbackRating })
  @IsOptional()
  @IsEnum(FeedbackRating)
  rating?: FeedbackRating;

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
