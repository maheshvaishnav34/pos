import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../database/prisma.service.js';

const DEVICE_HEARTBEAT_TIMEOUT_MINUTES = 5;
const WEBHOOK_LOG_RETENTION_DAYS = 90;

@Injectable()
export class SettingsMaintenanceJob {
  private readonly logger = new Logger(SettingsMaintenanceJob.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Marks devices offline if no heartbeat has been received within 5 minutes.
   */
  @Cron('*/1 * * * *')
  async markStaleDevicesOffline(now = new Date()): Promise<number> {
    try {
      const prismaWithDevices: Partial<typeof this.prisma> = this.prisma;
      if (typeof prismaWithDevices.deviceRegistration?.updateMany !== 'function') {
        return 0;
      }
      const cutoff = new Date(now.getTime() - DEVICE_HEARTBEAT_TIMEOUT_MINUTES * 60_000);
      const result = await prismaWithDevices.deviceRegistration.updateMany({
        where: {
          isOnline: true,
          OR: [{ lastHeartbeatAt: { lt: cutoff } }, { lastHeartbeatAt: null }],
        },
        data: { isOnline: false },
      });
      return result.count;
    } catch (err) {
      this.logger.error(`Failed marking stale devices offline: ${String(err)}`);
      return 0;
    }
  }

  /**
   * Rotates/purges webhook logs older than 90 days nightly at 3:00 AM UTC.
   */
  @Cron('0 3 * * *')
  async purgeExpiredWebhookLogs(now = new Date()): Promise<number> {
    try {
      const prismaWithLogs: Partial<typeof this.prisma> = this.prisma;
      if (typeof prismaWithLogs.webhookLog?.deleteMany !== 'function') {
        return 0;
      }
      const cutoff = new Date(now.getTime() - WEBHOOK_LOG_RETENTION_DAYS * 86_400_000);
      const result = await prismaWithLogs.webhookLog.deleteMany({
        where: {
          createdAt: { lt: cutoff },
        },
      });
      return result.count;
    } catch (err) {
      this.logger.error(`Failed purging expired webhook logs: ${String(err)}`);
      return 0;
    }
  }
}
