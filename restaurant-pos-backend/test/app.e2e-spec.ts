import type { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import helmet from 'helmet';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createGlobalValidationPipe } from '../src/common/pipes/validation.pipe.js';
import { PrismaService } from '../src/database/prisma.service.js';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.PORT = '3000';
  process.env.DATABASE_URL =
    'postgresql://test_user:test_pass@localhost:5432/test_db?schema=public';
  process.env.REDIS_HOST = 'localhost';
  process.env.REDIS_PORT = '6379';
  process.env.JWT_SECRET = 'test-jwt-secret-value-at-least-16';
  process.env.FRONTEND_URL = 'http://localhost:3001';
});

import { AppModule } from '../src/app.module.js';

describe('Application Foundation (e2e)', () => {
  let app: INestApplication<App> | undefined;
  let checkHealthMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    checkHealthMock = vi.fn().mockResolvedValue({ status: 'up', responseTimeMs: 1.1 });

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({
        checkHealth: checkHealthMock,
        onModuleInit: vi.fn(),
        onModuleDestroy: vi.fn(),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    app.use(helmet());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(createGlobalValidationPipe());
    await app.init();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  it('GET /api/v1 should return standardized response envelope', async () => {
    if (!app) {
      throw new Error('Application failed to initialize');
    }

    const res = await request(app.getHttpServer()).get('/api/v1').expect(200);

    expect(res.headers['x-request-id']).toBeDefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.body).toMatchObject({
      success: true,
      statusCode: 200,
      message: 'Service is online',
      data: 'Hello World!',
      path: '/api/v1',
    });
  });

  it('GET /api/v1/health should return 200 when database is up', async () => {
    if (!app) {
      throw new Error('Application failed to initialize');
    }

    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);

    expect(res.body).toMatchObject({
      success: true,
      statusCode: 200,
      message: 'Application health status retrieved',
      data: {
        status: 'ok',
        service: 'restaurant-pos-backend',
        environment: 'test',
        checks: {
          database: {
            status: 'up',
            responseTimeMs: 1.1,
          },
        },
      },
      path: '/api/v1/health',
    });
    expect(JSON.stringify(res.body)).not.toContain('test_pass');
  });

  it('GET /api/v1/health should return 503 when database is down', async () => {
    if (!app) {
      throw new Error('Application failed to initialize');
    }

    checkHealthMock.mockResolvedValue({ status: 'down' });

    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(503);

    expect(res.body).toMatchObject({
      success: false,
      statusCode: 503,
      error: 'Service Unavailable',
      details: {
        status: 'degraded',
        checks: {
          database: {
            status: 'down',
          },
        },
      },
      path: '/api/v1/health',
    });
  });

  it('GET /api/v1/nonexistent should return standardized 404 error', async () => {
    if (!app) {
      throw new Error('Application failed to initialize');
    }

    const res = await request(app.getHttpServer()).get('/api/v1/nonexistent').expect(404);

    expect(res.body).toMatchObject({
      success: false,
      statusCode: 404,
      path: '/api/v1/nonexistent',
    });
  });
});
