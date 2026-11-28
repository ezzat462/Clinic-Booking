import { SetMetadata } from '@nestjs/common';
import { Role } from '@prisma/client';

export const ROLES_KEY = 'roles';
// Usage: @Roles(Role.ADMIN) on a controller method (with JwtAuthGuard).
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
