import { ServiceUnavailableException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { appConfig, type AppConfig } from '../config/app.config.js';
import { PrismaService } from '../database/prisma.service.js';
import { HealthService } from './health.service.js';

describe('HealthService', () => {
  let service: HealthService;
  let prismaCheckHealth: ReturnType<typeof vi.fn>;

  const mockAppConfig: AppConfig = {
    name: 'restaurant-pos-backend',
    nodeEnv: 'test',
    port: 3000,
    apiPrefix: 'api/v1',
    corsOrigins: ['http://localhost:3001'],
    swaggerEnabled: true,
  };

  beforeEach(async () => {
    prismaCheckHealth = vi.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HealthService,
        {
          provide: PrismaService,
          useValue: {
            checkHealth: prismaCheckHealth,
          },
        },
        {
          provide: appConfig.KEY,
          useValue: mockAppConfig,
        },
      ],
    }).compile();

    service = module.get<HealthService>(HealthService);
  });

  it('should return healthy status when database is up', async () => {
    prismaCheckHealth.mockResolvedValue({ status: 'up', responseTimeMs: 1.5 });

    const result = await service.getHealth();

    expect(result.status).toBe('ok');
    expect(result.service).toBe('restaurant-pos-backend');
    expect(result.environment).toBe('test');
    expect(result.checks.database).toEqual({ status: 'up', responseTimeMs: 1.5 });
    expect(typeof result.uptimeSeconds).toBe('number');
    expect(typeof result.timestamp).toBe('string');
  });

  it('should throw ServiceUnavailableException when database is down without leaking secrets', async () => {
    prismaCheckHealth.mockResolvedValue({ status: 'down' });

    await expect(service.getHealth()).rejects.toThrow(ServiceUnavailableException);

    try {
      await service.getHealth();
    } catch (error) {
      expect(error).toBeInstanceOf(ServiceUnavailableException);
      const response = (error as ServiceUnavailableException).getResponse() as Record<
        string,
        unknown
      >;
      expect(response.statusCode).toBe(503);
      expect(response.details).toMatchObject({
        status: 'degraded',
        checks: { database: { status: 'down' } },
      });
      expect(JSON.stringify(response)).not.toContain('jwtSecret');
      expect(JSON.stringify(response)).not.toContain('DATABASE_URL');
    }
  });
});
