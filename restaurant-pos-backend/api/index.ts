import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { IncomingMessage, ServerResponse } from 'node:http';
import helmet from 'helmet';
import { AppModule } from '../src/app.module.js';
import { createGlobalValidationPipe } from '../src/common/pipes/validation.pipe.js';
import { appConfig, type AppConfig } from '../src/config/app.config.js';
import { setupSwagger } from '../src/config/swagger.config.js';

type ExpressHandler = (req: IncomingMessage, res: ServerResponse) => void;

let cachedHandler: Promise<ExpressHandler> | null = null;

async function bootstrapServerlessHandler(): Promise<ExpressHandler> {
  const isProduction = process.env.NODE_ENV === 'production';

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: new ConsoleLogger({
      json: isProduction,
      logLevels: isProduction
        ? ['log', 'warn', 'error', 'fatal']
        : ['log', 'warn', 'error', 'fatal', 'debug'],
      redact: [
        'password',
        'currentPassword',
        'newPassword',
        'passwordHash',
        'authorization',
        'cookie',
        'refreshToken',
        'accessToken',
        'jwtSecret',
        'JWT_SECRET',
        'JWT_REFRESH_SECRET',
        'DATABASE_URL',
      ],
    }),
  });

  const cfg = app.get<AppConfig>(appConfig.KEY);

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cookieParser());

  app.enableCors({
    origin: cfg.corsOrigins.length > 0 ? cfg.corsOrigins : false,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  });

  app.setGlobalPrefix(cfg.apiPrefix);
  app.useGlobalPipes(createGlobalValidationPipe());
  setupSwagger(app, cfg);

  await app.init();
  return app.getHttpAdapter().getInstance() as ExpressHandler;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  cachedHandler ??= bootstrapServerlessHandler();
  const expressApp = await cachedHandler;
  expressApp(req, res);
}
