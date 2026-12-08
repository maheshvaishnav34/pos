import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { trimString } from '../../../common/utils/query.util.js';

export class ApproveRefundDto {
  @ApiPropertyOptional({ example: 'Approved after manager bill verification' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  approvalNotes?: string;
}
