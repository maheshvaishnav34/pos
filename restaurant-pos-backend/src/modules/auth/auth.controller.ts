import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { ResponseMessage } from '../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Public } from '../../common/decorators/public.decorator.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../common/interfaces/request-with-id.interface.js';
import { authConfig } from '../../config/auth.config.js';
import { AuthService } from './auth.service.js';
import { AuthTokensResponseDto, ForgotPasswordResponseDto } from './dto/auth-response.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { LogoutDto } from './dto/logout.dto.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    @Inject(authConfig.KEY)
    private readonly authCfg: ConfigType<typeof authConfig>,
  ) {}

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ResponseMessage('Authentication successful')
  @ApiOperation({ summary: 'Authenticate user with email or username and password' })
  @ApiOkResponse({ type: AuthTokensResponseDto })
  async login(
    @Body() dto: LoginDto,
    @Req() req: RequestWithId,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthTokensResponseDto> {
    const result = await this.authService.login(dto, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
      requestId: req.requestId ?? null,
    });

    this.setRefreshCookie(res, result.refreshToken);
    return result;
  }

  @Post('refresh')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ResponseMessage('Tokens refreshed successfully')
  @ApiOperation({ summary: 'Rotate refresh token and issue a fresh token pair' })
  @ApiOkResponse({ type: AuthTokensResponseDto })
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: RequestWithId,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthTokensResponseDto> {
    const rawRefreshToken = dto.refreshToken ?? req.cookies?.[this.authCfg.refreshCookieName];

    try {
      const result = await this.authService.refresh(rawRefreshToken, {
        ipAddress: req.ip ?? null,
        userAgent: req.header('user-agent') ?? null,
        requestId: req.requestId ?? null,
      });

      this.setRefreshCookie(res, result.refreshToken);
      return result;
    } catch (error) {
      this.clearRefreshCookie(res);
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @ResponseMessage('Logged out successfully')
  @ApiOperation({ summary: 'Revoke refresh token(s) and clear session cookie' })
  async logout(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: LogoutDto,
    @Req() req: RequestWithId,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ loggedOut: true }> {
    const rawRefreshToken = dto.refreshToken ?? req.cookies?.[this.authCfg.refreshCookieName];

    const result = await this.authService.logout(actor, rawRefreshToken, dto.allSessions ?? false, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
      requestId: req.requestId ?? null,
    });

    this.clearRefreshCookie(res);
    return result;
  }

  @Get('me')
  @ApiBearerAuth('access-token')
  @ResponseMessage('Current user profile retrieved')
  @ApiOperation({ summary: 'Get authenticated user profile, roles, permissions, and scope' })
  me(@CurrentUser() actor: AuthenticatedUser): AuthenticatedUser {
    return this.authService.getMe(actor);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @ResponseMessage('Password changed successfully')
  @ApiOperation({ summary: 'Change password for authenticated user' })
  async changePassword(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: RequestWithId,
  ): Promise<{ changed: true }> {
    return this.authService.changePassword(actor, dto, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
      requestId: req.requestId ?? null,
    });
  }

  @Post('forgot-password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ResponseMessage('Password reset request processed')
  @ApiOperation({ summary: 'Initiate password recovery without disclosing account existence' })
  @ApiOkResponse({ type: ForgotPasswordResponseDto })
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @Req() req: RequestWithId,
  ): Promise<ForgotPasswordResponseDto> {
    return this.authService.forgotPassword(dto, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
      requestId: req.requestId ?? null,
    });
  }

  @Post('reset-password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ResponseMessage('Password reset successfully')
  @ApiOperation({ summary: 'Reset password using a valid single-use reset token' })
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @Req() req: RequestWithId,
  ): Promise<{ reset: true }> {
    return this.authService.resetPassword(dto, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
      requestId: req.requestId ?? null,
    });
  }

  private setRefreshCookie(res: Response, refreshToken: string): void {
    res.cookie(this.authCfg.refreshCookieName, refreshToken, {
      httpOnly: true,
      secure: this.authCfg.cookieSecure,
      sameSite: this.authCfg.cookieSameSite,
      path: '/api/v1/auth',
      maxAge: this.authCfg.refreshTokenTtlMs,
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(this.authCfg.refreshCookieName, {
      httpOnly: true,
      secure: this.authCfg.cookieSecure,
      sameSite: this.authCfg.cookieSameSite,
      path: '/api/v1/auth',
    });
  }
}
