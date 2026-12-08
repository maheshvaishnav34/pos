import { Global, Module } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { authConfig } from '../../config/auth.config.js';
import { PrismaModule } from '../../database/prisma.module.js';
import { TenantAuthorizationService } from './tenant-authorization.service.js';

@Global()
@Module({
  imports: [
    PrismaModule,
    JwtModule.registerAsync({
      global: true,
      inject: [authConfig.KEY],
      useFactory: (cfg: ConfigType<typeof authConfig>) => ({
        secret: cfg.jwtAccessSecret,
        signOptions: {
          issuer: cfg.jwtIssuer,
          audience: cfg.jwtAudience,
        },
      }),
    }),
  ],
  providers: [TenantAuthorizationService],
  exports: [TenantAuthorizationService, JwtModule],
})
export class AuthorizationModule {}
