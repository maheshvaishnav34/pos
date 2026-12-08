import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import {
  NoopPasswordResetDispatcher,
  PASSWORD_RESET_DISPATCHER,
} from './password-reset.dispatcher.js';

@Module({
  imports: [PrismaModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    {
      provide: PASSWORD_RESET_DISPATCHER,
      useClass: NoopPasswordResetDispatcher,
    },
  ],
  exports: [AuthService],
})
export class AuthModule {}
