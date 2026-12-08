import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { databaseConfig } from '../config/database.config.js';
import { PrismaClient } from '../generated/prisma/client.js';

export interface DatabaseHealthStatus {
  status: 'up' | 'down';
  responseTimeMs?: number;
}

const HEALTH_CHECK_TIMEOUT_MS = 3000;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor(
    @Inject(databaseConfig.KEY)
    dbConfig: ConfigType<typeof databaseConfig>,
  ) {
    const adapter = new PrismaPg({
      connectionString: dbConfig.url,
      max: dbConfig.poolMax,
      idleTimeoutMillis: dbConfig.idleTimeoutMs,
      connectionTimeoutMillis: dbConfig.connectionTimeoutMs,
    });

    super({
      adapter,
      log: dbConfig.logQueries ? ['warn', 'error'] : ['error'],
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
      this.logger.log('Database connection established');
    } catch {
      this.logger.warn(
        'Initial database connection failed; health checks will report database status as down until connectivity is restored',
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    this.logger.log('Database connection closed');
  }

  async checkHealth(): Promise<DatabaseHealthStatus> {
    const startedAt = process.hrtime.bigint();
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

    try {
      await Promise.race([
        this.$queryRaw`SELECT 1`,
        new Promise<never>((_, reject) => {
          timeoutHandle = setTimeout(() => {
            reject(new Error('Database health check timed out'));
          }, HEALTH_CHECK_TIMEOUT_MS);
        }),
      ]);

      const responseTimeMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      return {
        status: 'up',
        responseTimeMs: Number(responseTimeMs.toFixed(2)),
      };
    } catch {
      this.logger.warn('Database connectivity health check failed');
      return {
        status: 'down',
      };
    } finally {
      if (timeoutHandle !== undefined) {
        clearTimeout(timeoutHandle);
      }
    }
  }
}
