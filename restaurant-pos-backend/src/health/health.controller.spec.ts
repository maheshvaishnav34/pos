import { Test, TestingModule } from '@nestjs/testing';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';

describe('HealthController', () => {
  let controller: HealthController;
  let getHealthMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    getHealthMock = vi.fn();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: HealthService,
          useValue: {
            getHealth: getHealthMock,
          },
        },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('should delegate health check to HealthService', async () => {
    const expected = {
      status: 'ok',
      service: 'restaurant-pos-backend',
      environment: 'test',
      uptimeSeconds: 10,
      timestamp: '2026-11-27T09:00:00.000Z',
      checks: {
        database: { status: 'up', responseTimeMs: 1.2 },
      },
    };
    getHealthMock.mockResolvedValue(expected);

    const result = await controller.check();

    expect(getHealthMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual(expected);
  });
});
