import { registerAs } from '@nestjs/config';

export interface AuthConfig {
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
  jwtIssuer: string;
  jwtAudience: string;
  accessTokenTtl: string;
  refreshTokenTtl: string;
  refreshTokenTtlMs: number;
  passwordResetTtlMinutes: number;
  refreshCookieName: string;
  cookieSecure: boolean;
  cookieSameSite: 'strict' | 'lax';
  throttleTtlMs: number;
  throttleLimit: number;
  authenticatedThrottleLimit?: number;
  authThrottleLimit: number;
}

function parseDurationToMs(rawDuration: string, fallbackMs: number): number {
  const match = /^(\d+)([smhd])$/i.exec(rawDuration.trim());
  if (!match) {
    return fallbackMs;
  }

  const amount = Number.parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };

  return amount * (multipliers[unit] ?? 1000);
}

export const authConfig = registerAs('auth', (): AuthConfig => {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const accessTokenTtl = process.env.JWT_ACCESS_EXPIRES_IN?.trim() || '15m';
  const refreshTokenTtl = process.env.JWT_REFRESH_EXPIRES_IN?.trim() || '7d';
  const resetMinutes = Number.parseInt(process.env.PASSWORD_RESET_EXPIRES_MINUTES ?? '15', 10);
  const throttleTtlMs = Number.parseInt(process.env.THROTTLE_TTL_MS ?? '60000', 10);
  const parsedThrottleLimit = Number.parseInt(process.env.THROTTLE_LIMIT ?? '100', 10);
  const throttleLimit = Number.isNaN(parsedThrottleLimit) ? 100 : parsedThrottleLimit;
  const parsedAuthedLimit = Number.parseInt(
    process.env.AUTHED_THROTTLE_LIMIT ??
      String(process.env.THROTTLE_LIMIT ? Math.max(throttleLimit, 300) : 300),
    10,
  );
  const authenticatedThrottleLimit = Number.isNaN(parsedAuthedLimit) ? 300 : parsedAuthedLimit;
  const authThrottleLimit = Number.parseInt(process.env.AUTH_THROTTLE_LIMIT ?? '10', 10);
  const cookieSecureRaw = process.env.COOKIE_SECURE;
  const cookieSecure =
    cookieSecureRaw !== undefined
      ? cookieSecureRaw.toLowerCase() === 'true'
      : nodeEnv === 'production';

  const jwtAccessSecret = process.env.JWT_SECRET ?? '';
  const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET?.trim() || jwtAccessSecret;

  return {
    jwtAccessSecret,
    jwtRefreshSecret,
    jwtIssuer: 'restaurant-pos-backend',
    jwtAudience: 'restaurant-pos-api',
    accessTokenTtl,
    refreshTokenTtl,
    refreshTokenTtlMs: parseDurationToMs(refreshTokenTtl, 7 * 24 * 60 * 60 * 1000),
    passwordResetTtlMinutes: Number.isNaN(resetMinutes) ? 15 : resetMinutes,
    refreshCookieName: process.env.REFRESH_COOKIE_NAME?.trim() || 'refresh_token',
    cookieSecure,
    cookieSameSite: nodeEnv === 'production' ? 'strict' : 'lax',
    throttleTtlMs: Number.isNaN(throttleTtlMs) ? 60_000 : throttleTtlMs,
    throttleLimit,
    authenticatedThrottleLimit,
    authThrottleLimit: Number.isNaN(authThrottleLimit) ? 10 : authThrottleLimit,
  };
});
