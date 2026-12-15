import {
  getScopeFor,
  roleHasPermission,
  type Permission,
  type Role,
  type ScopeFilter,
} from "@/config/permissions";
import { ForbiddenError } from "@/lib/errors";

/**
 * Authorisation guards.
 *
 * These are pure functions so they are easy to test. Server actions and
 * services must load the user server-side and then call these guards; the UI
 * must never be the only place a permission is checked.
 */

export interface Principal {
  id: string;
  role: Role;
}

export function can(principal: Principal, permission: Permission): boolean {
  return roleHasPermission(principal.role, permission);
}

export function assertPermission(principal: Principal, permission: Permission): void {
  if (!can(principal, permission)) {
    throw new ForbiddenError(`Missing permission: ${permission}`);
  }
}

export function assertAnyPermission(
  principal: Principal,
  permissions: readonly Permission[],
): void {
  if (!permissions.some((permission) => can(principal, permission))) {
    throw new ForbiddenError(`Missing required permission`);
  }
}

export function requireScope(principal: Principal): ScopeFilter {
  return getScopeFor(principal.role, principal.id);
}
