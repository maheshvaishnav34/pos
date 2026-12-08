import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

export const OptionalJsonBody = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): unknown => {
    const request = ctx.switchToHttp().getRequest<{ body?: unknown }>();
    return request.body ?? {};
  },
);
