import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MinLength } from 'class-validator';

export class LogoutDto {
  @ApiPropertyOptional({
    description: 'Refresh token to revoke (optional if sent via HttpOnly cookie)',
  })
  @IsOptional()
  @IsString()
  @MinLength(16)
  refreshToken?: string;

  @ApiPropertyOptional({
    description: 'Revoke all active sessions for the authenticated user',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  allSessions?: boolean;
}
