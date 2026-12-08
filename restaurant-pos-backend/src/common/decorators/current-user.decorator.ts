import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthenticatedUser } from '../interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../interfaces/request-with-id.interface.js';

export const CurrentUser = createParamDecorator(
  (data: keyof AuthenticatedUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<RequestWithId>();
    const user = request.user;
    if (!user) {
      return undefined;
    }

    return data ? user[data] : user;
  },
);
