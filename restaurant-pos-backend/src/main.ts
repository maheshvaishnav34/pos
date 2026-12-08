import { ConsoleLogger, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { createGlobalValidationPipe } from './common/pipes/validation.pipe.js';
import { appConfig, type AppConfig } from './config/app.config.js';
import { setupSwagger } from './config/swagger.config.js';

async function bootstrap(): Promise<void> {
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
  app.enableShutdownHooks();

  setupSwagger(app, cfg);

  const server = app.getHttpServer();
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  await app.listen(cfg.port, '0.0.0.0');

  const logger = new Logger('Bootstrap');
  logger.log(
    `Application running in ${cfg.nodeEnv} mode on http://localhost:${cfg.port}/${cfg.apiPrefix}`,
  );
  if (cfg.swaggerEnabled) {
    logger.log(`Swagger documentation available at http://localhost:${cfg.port}/api/docs`);
  }
}

await bootstrap();
