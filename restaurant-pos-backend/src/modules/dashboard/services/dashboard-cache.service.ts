import { createHash } from 'node:crypto';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { redisConfig, type RedisConfig } from '../../../config/redis.config.js';
import type {
  DashboardCacheKeyParams,
  DashboardCachePort,
} from '../interfaces/dashboard-cache.interface.js';

interface CachedEntry {
  value: unknown;
  expiresAtMs: number;
  businessIds: string[];
  outletIds: string[];
}

const DEFAULT_CACHE_TTL_SECONDS = 60;
const MAX_CACHE_ENTRIES = 1000;

@Injectable()
export class DashboardCacheService implements DashboardCachePort {
  private readonly store = new Map<string, CachedEntry>();
  private readonly keyPrefix: string;

  constructor(
    @Optional()
    @Inject(redisConfig.KEY)
    redisCfg?: RedisConfig,
  ) {
    this.keyPrefix = redisCfg?.keyPrefix ?? 'restaurant-pos:';
  }

  buildKey(params: DashboardCacheKeyParams): string {
    const scopeDigest = createHash('sha256')
      .update(
        JSON.stringify({
          scopeType: params.scope.scopeType,
          isSuperAdmin: params.scope.isSuperAdmin,
          businessIds: params.scope.businessIds,
          outletIds: params.scope.outletIds,
          authSig: params.scope.authorizationSignature,
          currency: params.scope.currency,
          extra: params.extra ?? {},
        }),
      )
      .digest('hex')
      .slice(0, 24);

    const bizTag =
      params.scope.businessIds.length === 1
        ? params.scope.businessIds[0]
        : `multi-${params.scope.businessIds.length}`;
    const outletTag =
      params.scope.outletIds.length === 1
        ? params.scope.outletIds[0]
        : `multi-${params.scope.outletIds.length}`;

    return `${this.keyPrefix}dashboard:${params.endpoint}:biz:${bizTag}:out:${outletTag}:period:${params.dateRange.period}:tz:${params.dateRange.timezone}:from:${params.dateRange.startLocalDate}:to:${params.dateRange.endLocalDate}:sig:${scopeDigest}`;
  }

  get<T>(key: string): Promise<T | null> {
    const entry = this.store.get(key);
    if (!entry) {
      return Promise.resolve(null);
    }

    if (entry.expiresAtMs <= Date.now()) {
      this.store.delete(key);
      return Promise.resolve(null);
    }

    return Promise.resolve(entry.value as T);
  }

  setWithTags<T>(
    key: string,
    value: T,
    tags: { businessIds: string[]; outletIds: string[] },
    ttlSeconds = DEFAULT_CACHE_TTL_SECONDS,
  ): Promise<void> {
    if (this.store.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }

    this.store.set(key, {
      value,
      expiresAtMs: Date.now() + ttlSeconds * 1000,
      businessIds: tags.businessIds,
      outletIds: tags.outletIds,
    });
    return Promise.resolve();
  }

  set<T>(key: string, value: T, ttlSeconds = DEFAULT_CACHE_TTL_SECONDS): Promise<void> {
    return this.setWithTags(key, value, { businessIds: [], outletIds: [] }, ttlSeconds);
  }

  invalidateByBusiness(businessId: string): Promise<void> {
    for (const [key, entry] of this.store.entries()) {
      if (entry.businessIds.includes(businessId) || key.includes(`:biz:${businessId}:`)) {
        this.store.delete(key);
      }
    }
    return Promise.resolve();
  }

  invalidateByOutlet(businessId: string, outletId: string): Promise<void> {
    for (const [key, entry] of this.store.entries()) {
      if (
        entry.outletIds.includes(outletId) ||
        entry.businessIds.includes(businessId) ||
        key.includes(`:out:${outletId}:`)
      ) {
        this.store.delete(key);
      }
    }
    return Promise.resolve();
  }

  clearAll(): Promise<void> {
    this.store.clear();
    return Promise.resolve();
  }
}
