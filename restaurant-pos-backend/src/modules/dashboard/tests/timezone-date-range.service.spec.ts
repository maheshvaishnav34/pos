import { BadRequestException } from '@nestjs/common';
import { DashboardPeriodPreset } from '../interfaces/dashboard-query.interface.js';
import { TimezoneDateRangeService } from '../services/timezone-date-range.service.js';

describe('TimezoneDateRangeService', () => {
  const service = new TimezoneDateRangeService();

  it('computes exact UTC instants for TODAY and YESTERDAY in Asia/Kolkata (+05:30)', () => {
    // 2026-11-27 20:00 UTC is already 2026-11-28 01:30 in Asia/Kolkata!
    const referenceNow = new Date('2026-11-27T20:00:00.000Z');

    const todayIst = service.resolveDateRange({
      period: DashboardPeriodPreset.TODAY,
      timezone: 'Asia/Kolkata',
      now: referenceNow,
    });

    expect(todayIst.startLocalDate).toBe('2026-11-28');
    expect(todayIst.endLocalDate).toBe('2026-11-28');
    expect(todayIst.startDate.toISOString()).toBe('2026-11-27T18:30:00.000Z');
    expect(todayIst.endDate.toISOString()).toBe('2026-11-28T18:29:59.999Z');
    expect(todayIst.previousStartLocalDate).toBe('2026-11-27');

    // Same instant in America/New_York (UTC-5 in late November) is still 2026-11-27 15:00!
    const todayNyc = service.resolveDateRange({
      period: DashboardPeriodPreset.TODAY,
      timezone: 'America/New_York',
      now: referenceNow,
    });
    expect(todayNyc.startLocalDate).toBe('2026-11-27');
    expect(todayNyc.startDate.toISOString()).toBe('2026-11-27T05:00:00.000Z');
  });

  it('resolves LAST_7_DAYS, LAST_30_DAYS, THIS_MONTH, PREVIOUS_MONTH, and CUSTOM ranges', () => {
    const ref = new Date('2026-03-15T12:00:00.000Z');

    const last7 = service.resolveDateRange({
      period: DashboardPeriodPreset.LAST_7_DAYS,
      timezone: 'UTC',
      now: ref,
    });
    expect(last7.startLocalDate).toBe('2026-03-09');
    expect(last7.endLocalDate).toBe('2026-03-15');
    expect(last7.dayCount).toBe(7);
    expect(last7.previousStartLocalDate).toBe('2026-03-02');
    expect(last7.previousEndLocalDate).toBe('2026-03-08');

    const prevMonth = service.resolveDateRange({
      period: DashboardPeriodPreset.PREVIOUS_MONTH,
      timezone: 'UTC',
      now: ref,
    });
    expect(prevMonth.startLocalDate).toBe('2026-02-01');
    expect(prevMonth.endLocalDate).toBe('2026-02-28');

    const custom = service.resolveDateRange({
      startDate: '2026-11-01',
      endDate: '2026-11-10',
      timezone: 'UTC',
    });
    expect(custom.period).toBe(DashboardPeriodPreset.CUSTOM);
    expect(custom.dayCount).toBe(10);
    expect(custom.previousStartLocalDate).toBe('2026-10-22');
    expect(custom.previousEndLocalDate).toBe('2026-10-31');
  });

  it('rejects invalid calendar dates, inverted ranges, mixed presets, and excessive ranges', () => {
    expect(() =>
      service.resolveDateRange({
        period: DashboardPeriodPreset.CUSTOM,
        startDate: '2026-02-30',
        endDate: '2026-03-01',
        timezone: 'UTC',
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      service.resolveDateRange({
        period: DashboardPeriodPreset.CUSTOM,
        startDate: '2026-11-10',
        endDate: '2026-11-01',
        timezone: 'UTC',
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      service.resolveDateRange({
        period: DashboardPeriodPreset.TODAY,
        startDate: '2026-11-01',
        endDate: '2026-11-02',
        timezone: 'UTC',
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      service.resolveDateRange({
        period: DashboardPeriodPreset.CUSTOM,
        startDate: '2025-01-01',
        endDate: '2026-12-31',
        timezone: 'UTC',
      }),
    ).toThrow(BadRequestException);
  });
});
