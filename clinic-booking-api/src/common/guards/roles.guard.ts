import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';

// Must run AFTER JwtAuthGuard: it reads req.user.role and compares it
// with the roles set by @Roles(...). No @Roles = any authenticated user.
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!roles || roles.length === 0) return true;
    const request = ctx.switchToHttp().getRequest();
    if (!roles.includes(request.user?.role)) {
      throw new ForbiddenException('You do not have permission for this action');
    }
    return true;
  }
}
