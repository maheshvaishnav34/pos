import { registerAs } from '@nestjs/config';

export interface RedisConfig {
  host: string;
  port: number;
  password: string | undefined;
  db: number;
  keyPrefix: string;
}

export const redisConfig = registerAs('redis', (): RedisConfig => {
  const port = Number.parseInt(process.env.REDIS_PORT ?? '6379', 10);
  const db = Number.parseInt(process.env.REDIS_DB ?? '0', 10);
  const password = process.env.REDIS_PASSWORD?.trim();

  return {
    host: process.env.REDIS_HOST?.trim() || 'localhost',
    port: Number.isNaN(port) ? 6379 : port,
    password: password && password.length > 0 ? password : undefined,
    db: Number.isNaN(db) ? 0 : db,
    keyPrefix: 'restaurant-pos:',
  };
});
