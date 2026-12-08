import { registerAs } from '@nestjs/config';
import { parseCorsOrigins } from '../common/utils/env.util.js';

export type NodeEnvironment = 'development' | 'production' | 'test';

export interface AppConfig {
  name: string;
  nodeEnv: NodeEnvironment;
  port: number;
  apiPrefix: string;
  corsOrigins: string[];
  swaggerEnabled: boolean;
}

export const appConfig = registerAs('app', (): AppConfig => {
  const nodeEnv = (process.env.NODE_ENV as NodeEnvironment | undefined) ?? 'development';
  const port = Number.parseInt(process.env.PORT ?? '3000', 10);
  const frontendUrl = process.env.FRONTEND_URL ?? 'http://localhost:3001';
  const swaggerRaw = process.env.SWAGGER_ENABLED;
  const swaggerEnabled =
    swaggerRaw !== undefined ? swaggerRaw.toLowerCase() === 'true' : nodeEnv !== 'production';

  return {
    name: 'restaurant-pos-backend',
    nodeEnv,
    port: Number.isNaN(port) ? 3000 : port,
    apiPrefix: 'api/v1',
    corsOrigins: parseCorsOrigins(frontendUrl),
    swaggerEnabled,
  };
});
