import type { Request } from 'express';
import type { AuthenticatedUser } from './authenticated-user.interface.js';

export interface RequestWithId extends Request {
  requestId?: string;
  user?: AuthenticatedUser;
  cookies: Record<string, string | undefined>;
}
