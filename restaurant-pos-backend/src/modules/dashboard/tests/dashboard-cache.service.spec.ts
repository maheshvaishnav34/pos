import {
  DashboardPeriodPreset,
  type ResolvedDashboardScope,
  type ResolvedDateRange,
} from '../interfaces/dashboard-query.interface.js';
import { DashboardCacheService } from '../services/dashboard-cache.service.js';

function makeScope(overrides: Partial<ResolvedDashboardScope> = {}): ResolvedDashboardScope {
  return {
    actorUserId: 'user-1',
    isSuperAdmin: false,
    scopeType: 'BUSINESS',
    businessIds: ['biz-a'],
    outletIds: ['outlet-1', 'outlet-2'],
    authorizedOutlets: [],
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    authorizationSignature: 'sig-owner-a',
    ...overrides,
  };
}

const sampleDateRange: ResolvedDateRange = {
  period: DashboardPeriodPreset.TODAY,
  timezone: 'Asia/Kolkata',
  startDate: new Date('2026-11-26T18:30:00.000Z'),
  endDate: new Date('2026-11-27T18:29:59.999Z'),
  startLocalDate: '2026-11-27',
  endLocalDate: '2026-11-27',
  dayCount: 1,
  localDates: ['2026-11-27'],
  previousStartDate: new Date('2026-11-25T18:30:00.000Z'),
  previousEndDate: new Date('2026-11-26T18:29:59.999Z'),
  previousStartLocalDate: '2026-11-26',
  previousEndLocalDate: '2026-11-26',
};

describe('DashboardCacheService', () => {
  it('isolates cache keys across businesses, outlets, and actor authorization signatures', async () => {
    const cache = new DashboardCacheService();

    const ownerAKey = cache.buildKey({
      endpoint: 'summary',
      scope: makeScope(),
      dateRange: sampleDateRange,
    });
    const managerA1Key = cache.buildKey({
      endpoint: 'summary',
      scope: makeScope({
        actorUserId: 'mgr-1',
        scopeType: 'OUTLET',
        outletIds: ['outlet-1'],
        authorizationSignature: 'sig-mgr-1',
      }),
      dateRange: sampleDateRange,
    });
    const ownerBKey = cache.buildKey({
      endpoint: 'summary',
      scope: makeScope({
        actorUserId: 'owner-b',
        businessIds: ['biz-b'],
        outletIds: ['outlet-b1'],
        authorizationSignature: 'sig-owner-b',
      }),
      dateRange: sampleDateRange,
    });

    expect(ownerAKey).not.toBe(managerA1Key);
    expect(ownerAKey).not.toBe(ownerBKey);
    expect(managerA1Key).not.toBe(ownerBKey);

    await cache.setWithTags(
      ownerAKey,
      { totalOutlets: 2 },
      {
        businessIds: ['biz-a'],
        outletIds: ['outlet-1', 'outlet-2'],
      },
    );
    await cache.setWithTags(
      ownerBKey,
      { totalOutlets: 1 },
      {
        businessIds: ['biz-b'],
        outletIds: ['outlet-b1'],
      },
    );

    expect(await cache.get(managerA1Key)).toBeNull();
    expect(await cache.get(ownerAKey)).toEqual({ totalOutlets: 2 });

    // Invalidating biz-a leaves biz-b intact
    await cache.invalidateByBusiness('biz-a');
    expect(await cache.get(ownerAKey)).toBeNull();
    expect(await cache.get(ownerBKey)).toEqual({ totalOutlets: 1 });
  });
});
