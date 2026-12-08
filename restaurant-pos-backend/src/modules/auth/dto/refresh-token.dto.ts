import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MinLength } from 'class-validator';

export class RefreshTokenDto {
  @ApiPropertyOptional({
    description: 'Refresh token (optional if sent via HttpOnly refresh cookie)',
  })
  @IsOptional()
  @IsString()
  @MinLength(16)
  refreshToken?: string;
}
