import { ApiProperty } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';

export class AuthTokensResponseDto {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  refreshToken!: string;

  @ApiProperty({ example: 'Bearer' })
  tokenType!: 'Bearer';

  @ApiProperty({ example: 900 })
  expiresInSeconds!: number;

  @ApiProperty({ type: Object })
  user!: AuthenticatedUser;
}

export class ForgotPasswordResponseDto {
  @ApiProperty({ example: true })
  accepted!: boolean;

  @ApiProperty({
    example: 'If an account with that email exists, password reset instructions have been sent.',
  })
  message!: string;
}
