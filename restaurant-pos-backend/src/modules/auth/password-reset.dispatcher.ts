import { Injectable, Logger } from '@nestjs/common';

export const PASSWORD_RESET_DISPATCHER = Symbol('PASSWORD_RESET_DISPATCHER');

export interface PasswordResetNotification {
  userId: string;
  email: string;
  token: string;
  expiresAt: Date;
}

export interface PasswordResetDispatcher {
  dispatch(notification: PasswordResetNotification): Promise<void> | void;
}

@Injectable()
export class NoopPasswordResetDispatcher implements PasswordResetDispatcher {
  private readonly logger = new Logger(NoopPasswordResetDispatcher.name);

  dispatch(notification: PasswordResetNotification): void {
    this.logger.log(
      `Password reset token generated for user=${notification.userId} (delivery queued)`,
    );
  }
}
