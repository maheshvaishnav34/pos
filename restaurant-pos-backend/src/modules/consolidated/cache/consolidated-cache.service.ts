import net from 'node:net';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { redisConfig, type RedisConfig } from '../../../config/redis.config.js';

export const CONSOLIDATED_CACHE_TTL_SECONDS = 300;

interface MemoryCacheEntry {
  serialized: string;
  expiresAtMs: number;
}

export interface ConsolidatedCacheKeyInput {
  endpoint: string;
  businessId: string;
  from?: string;
  to?: string;
  outletIds: string[];
}

export interface RedisHealthStatus {
  status: 'up' | 'down' | 'fallback';
  host: string;
  port: number;
  latencyMs?: number;
  error?: string;
}

function encodeRespCommand(parts: string[]): Buffer {
  let out = `*${parts.length}\r\n`;
  for (const part of parts) {
    const byteLen = Buffer.byteLength(part, 'utf8');
    out += `$${byteLen}\r\n${part}\r\n`;
  }
  return Buffer.from(out, 'utf8');
}

function parseFirstRespReply(raw: string): string | null {
  if (raw.startsWith('+')) {
    return raw.slice(1).split('\r\n')[0] ?? null;
  }
  if (raw.startsWith('$-1')) {
    return null;
  }
  if (raw.startsWith('$')) {
    const firstCrlf = raw.indexOf('\r\n');
    if (firstCrlf === -1) return null;
    const len = Number.parseInt(raw.slice(1, firstCrlf), 10);
    if (Number.isNaN(len) || len < 0) return null;
    return raw.slice(firstCrlf + 2, firstCrlf + 2 + len);
  }
  return null;
}

@Injectable()
export class ConsolidatedCacheService {
  private readonly memoryStore = new Map<string, MemoryCacheEntry>();
  private readonly host: string;
  private readonly port: number;
  private readonly password: string | undefined;
  private readonly db: number;
  private readonly keyPrefix: string;

  constructor(
    @Optional()
    @Inject(redisConfig.KEY)
    redisCfg?: RedisConfig,
  ) {
    this.host = redisCfg?.host ?? 'localhost';
    this.port = redisCfg?.port ?? 6379;
    this.password = redisCfg?.password;
    this.db = redisCfg?.db ?? 0;
    this.keyPrefix = redisCfg?.keyPrefix ?? 'restaurant-pos:';
  }

  buildKey(input: ConsolidatedCacheKeyInput): string {
    const sortedOutlets =
      input.outletIds.length > 0 ? [...input.outletIds].sort().join(',') : 'all';
    const fromPart = input.from?.slice(0, 10) ?? 'all';
    const toPart = input.to?.slice(0, 10) ?? 'all';
    return `${this.keyPrefix}consolidated:${input.endpoint}:biz:${input.businessId}:out:${sortedOutlets}:from:${fromPart}:to:${toPart}`;
  }

  private async runRedisCommand(args: string[], timeoutMs = 250): Promise<string | null> {
    if (process.env.NODE_ENV === 'test') {
      throw new Error('Redis socket bypassed in test environment');
    }

    return new Promise<string | null>((resolve, reject) => {
      const socket = net.createConnection({ host: this.host, port: this.port });
      let buffer = '';
      let settled = false;

      const cleanup = () => {
        socket.removeAllListeners();
        socket.destroy();
      };

      socket.setTimeout(timeoutMs);
      socket.on('timeout', () => {
        if (!settled) {
          settled = true;
          cleanup();
          reject(new Error('Redis TCP timeout'));
        }
      });

      socket.on('error', (err) => {
        if (!settled) {
          settled = true;
          cleanup();
          reject(err);
        }
      });

      socket.on('connect', () => {
        const payloads: Buffer[] = [];
        if (this.password) {
          payloads.push(encodeRespCommand(['AUTH', this.password]));
        }
        if (this.db > 0) {
          payloads.push(encodeRespCommand(['SELECT', String(this.db)]));
        }
        payloads.push(encodeRespCommand(args));
        socket.write(Buffer.concat(payloads));
      });

      socket.on('data', (chunk: Buffer) => {
        buffer += chunk.toString('utf8');
        if (buffer.includes('\r\n') && !settled) {
          settled = true;
          const lines = buffer.split('\r\n');
          const lastNonEmptyIdx = lines.findLastIndex((l) => l.length > 0);
          const candidate =
            args[0] === 'GET' && buffer.includes('$')
              ? buffer.slice(buffer.lastIndexOf('$'))
              : (lines[lastNonEmptyIdx] ?? buffer);
          cleanup();
          resolve(parseFirstRespReply(candidate));
        }
      });
    });
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const remoteVal = await this.runRedisCommand(['GET', key]);
      if (remoteVal !== null) {
        return JSON.parse(remoteVal) as T;
      }
    } catch {
      // Fallback transparently to in-memory cache store
    }

    const entry = this.memoryStore.get(key);
    if (!entry) {
      return null;
    }
    if (entry.expiresAtMs <= Date.now()) {
      this.memoryStore.delete(key);
      return null;
    }
    return JSON.parse(entry.serialized) as T;
  }

  async set<T>(key: string, value: T, ttlSeconds = CONSOLIDATED_CACHE_TTL_SECONDS): Promise<void> {
    const serialized = JSON.stringify(value);
    this.memoryStore.set(key, {
      serialized,
      expiresAtMs: Date.now() + ttlSeconds * 1000,
    });

    try {
      await this.runRedisCommand(['SETEX', key, String(ttlSeconds), serialized]);
    } catch {
      // In-memory store retains the cached payload when Redis is offline
    }
  }

  async pingRedis(): Promise<RedisHealthStatus> {
    const started = Date.now();
    try {
      const reply = await this.runRedisCommand(['PING'], 300);
      return {
        status: reply === 'PONG' ? 'up' : 'fallback',
        host: this.host,
        port: this.port,
        latencyMs: Date.now() - started,
      };
    } catch (err) {
      return {
        status: process.env.NODE_ENV === 'test' ? 'fallback' : 'down',
        host: this.host,
        port: this.port,
        latencyMs: Date.now() - started,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
