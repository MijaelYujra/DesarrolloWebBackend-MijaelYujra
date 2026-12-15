import { SetMetadata } from '@nestjs/common';

export type UserRole = 'CUSTOMER' | 'ADMIN';
export const ROLES_KEY = 'roles';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
