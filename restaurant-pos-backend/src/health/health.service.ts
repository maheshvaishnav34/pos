import { HttpStatus, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from '../config/app.config.js';
import { PrismaService } from '../database/prisma.service.js';
import type { HealthStatusDto } from './dto/health-response.dto.js';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(appConfig.KEY)
    private readonly appCfg: ConfigType<typeof appConfig>,
  ) {}

  async getHealth(): Promise<HealthStatusDto> {
    const database = await this.prisma.checkHealth();
    const isDatabaseUp = database.status === 'up';

    const healthPayload: HealthStatusDto = {
      status: isDatabaseUp ? 'ok' : 'degraded',
      service: this.appCfg.name,
      environment: this.appCfg.nodeEnv,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      checks: {
        database,
      },
    };

    if (!isDatabaseUp) {
      throw new ServiceUnavailableException({
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        error: 'Service Unavailable',
        message: 'Application is degraded: database connectivity check failed',
        details: { ...healthPayload },
      });
    }

    return healthPayload;
  }
}
