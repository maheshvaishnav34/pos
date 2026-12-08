import { registerAs } from '@nestjs/config';

export interface DatabaseConfig {
  url: string;
  poolMax: number;
  idleTimeoutMs: number;
  connectionTimeoutMs: number;
  logQueries: boolean;
}

export const databaseConfig = registerAs('database', (): DatabaseConfig => {
  const poolMax = Number.parseInt(process.env.DB_POOL_MAX ?? '10', 10);
  const idleTimeoutMs = Number.parseInt(process.env.DB_IDLE_TIMEOUT_MS ?? '30000', 10);
  const connectionTimeoutMs = Number.parseInt(process.env.DB_CONNECTION_TIMEOUT_MS ?? '5000', 10);

  return {
    url: process.env.DATABASE_URL ?? '',
    poolMax: Number.isNaN(poolMax) ? 10 : poolMax,
    idleTimeoutMs: Number.isNaN(idleTimeoutMs) ? 30000 : idleTimeoutMs,
    connectionTimeoutMs: Number.isNaN(connectionTimeoutMs) ? 5000 : connectionTimeoutMs,
    logQueries: process.env.NODE_ENV === 'development',
  };
});
