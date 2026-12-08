import { Injectable, Logger } from '@nestjs/common';
import { isRecord } from '../../common/utils/env.util.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';

export type AuditStatus = 'SUCCESS' | 'FAILURE' | 'DENIED';

export interface AuditEventInput {
  actorUserId?: string | null;
  businessId?: string | null;
  outletId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  status: AuditStatus;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

const SENSITIVE_KEY_PATTERN = /(password|token|secret|hash|authorization|cookie)/i;

function sanitizeMetadata(input: unknown): unknown {
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeMetadata(item));
  }

  if (isRecord(input)) {
    const clean: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        clean[key] = '[REDACTED]';
      } else {
        clean[key] = sanitizeMetadata(value);
      }
    }
    return clean;
  }

  return input;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger('Audit');

  constructor(private readonly prisma: PrismaService) {}

  async log(event: AuditEventInput): Promise<void> {
    const sanitizedMeta = event.metadata
      ? (sanitizeMetadata(event.metadata) as Prisma.InputJsonValue)
      : undefined;

    const logLine = `${event.action} [${event.status}] target=${event.targetType}:${event.targetId ?? 'n/a'} actor=${event.actorUserId ?? 'anonymous'} reqId=${event.requestId ?? 'n/a'}`;
    if (event.status === 'SUCCESS') {
      this.logger.log(logLine);
    } else {
      this.logger.warn(logLine);
    }

    try {
      const auditDelegate = (this.prisma as unknown as { auditLog?: { create?: unknown } })
        .auditLog;
      if (!auditDelegate || typeof auditDelegate.create !== 'function') {
        return;
      }

      await this.prisma.auditLog.create({
        data: {
          actorUserId: event.actorUserId ?? null,
          businessId: event.businessId ?? null,
          outletId: event.outletId ?? null,
          action: event.action,
          targetType: event.targetType,
          targetId: event.targetId ?? null,
          status: event.status,
          ...(sanitizedMeta !== undefined ? { metadata: sanitizedMeta } : {}),
          ipAddress: event.ipAddress ?? null,
          userAgent: event.userAgent ? event.userAgent.slice(0, 512) : null,
          requestId: event.requestId ?? null,
        },
      });
    } catch {
      this.logger.warn(`Failed to persist audit log entry for action ${event.action}`);
    }
  }
}
