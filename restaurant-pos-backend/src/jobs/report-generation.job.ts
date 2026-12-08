import { Injectable, Logger, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../database/prisma.service.js';
import { OrderStatus, OutletStatus, Prisma } from '../generated/prisma/client.js';
import { formatDecimalMoney } from '../modules/menu/pricing/decimal-money.util.js';

const ZERO = new Prisma.Decimal('0.00');

function getLocalHourAndYesterdayDate(timezone: string, now = new Date()) {
  const hourFmt = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone || 'UTC',
    hour: '2-digit',
    hourCycle: 'h23',
  });
  const localHour = Number.parseInt(hourFmt.format(now), 10) % 24;

  const yesterday = new Date(now.getTime() - 86_400_000);
  const dateFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone || 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const yesterdayStr = dateFmt.format(yesterday);
  return { localHour, yesterdayStr };
}

@Injectable()
export class ReportGenerationJob {
  private readonly logger = new Logger(ReportGenerationJob.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly eventEmitter?: EventEmitter2,
  ) {}

  /**
   * Runs hourly at minute 0; checks each active outlet's IANA timezone and generates
   * the previous day's sales summary when local hour === 02 (2:00 AM outlet timezone).
   */
  @Cron('0 * * * *')
  async runNightlySalesSummary(): Promise<void> {
    try {
      const outlets = await this.prisma.outlet.findMany({
        where: { isActive: true, status: OutletStatus.ACTIVE },
        select: {
          id: true,
          timezone: true,
          settings: { select: { timezone: true } },
        },
      });

      const now = new Date();
      for (const outlet of outlets) {
        const tz = outlet.settings?.timezone ?? outlet.timezone ?? 'UTC';
        const { localHour, yesterdayStr } = getLocalHourAndYesterdayDate(tz, now);
        if (localHour !== 2) {
          continue;
        }
        await this.generateDailySummaryForOutletDate(outlet.id, yesterdayStr);
      }
    } catch (err) {
      this.logger.error(`ReportGenerationJob failed: ${String(err)}`);
    }
  }

  async generateDailySummaryForOutletDate(outletId: string, dateStr: string): Promise<void> {
    const from = new Date(`${dateStr}T00:00:00.000Z`);
    const to = new Date(`${dateStr}T23:59:59.999Z`);

    const orders = await this.prisma.order.findMany({
      where: {
        outletId,
        status: OrderStatus.COMPLETED,
        createdAt: { gte: from, lte: to },
      },
      select: { totalAmount: true, taxAmount: true, discountAmount: true },
    });

    let netSales = ZERO;
    let totalTax = ZERO;
    for (const o of orders) {
      netSales = netSales.plus(o.totalAmount);
      totalTax = totalTax.plus(o.taxAmount);
    }

    this.eventEmitter?.emit('report.daily_summary_generated', {
      outletId,
      date: dateStr,
      completedOrdersCount: orders.length,
      netSales: formatDecimalMoney(netSales),
      totalTax: formatDecimalMoney(totalTax),
    });
  }
}
