import type { RequestMetadata } from '../../modules/permissions/permissions.service.js';
import type { RequestWithId } from '../interfaces/request-with-id.interface.js';

export function extractRequestMetadata(req: RequestWithId): RequestMetadata {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.header('user-agent') ?? null,
    requestId: req.requestId ?? null,
  };
}
