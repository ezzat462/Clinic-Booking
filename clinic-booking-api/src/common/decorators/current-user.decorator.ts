import { createParamDecorator, ExecutionContext } from '@nestjs/common';

// Usage: @CurrentUser() user — the user object attached by JwtAuthGuard.
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);
