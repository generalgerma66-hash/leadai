import "server-only";

import type { Role } from "@/config/permissions";
import { assertPermission, type Principal } from "@/lib/auth/guards";
import { recordAuditEvent, type AuditRepository } from "@/lib/audit";
import { hashPassword } from "@/lib/auth/password";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import {
  createUsersRepository,
  findByEmail,
  type UserRow,
} from "@/lib/google-sheets/users";
import type { SheetRepository } from "@/lib/google-sheets/repository";
import { createId } from "@/lib/utils/id";

import type { UserCreateInput, UserUpdateInput } from "./user.schema";

/** Staff account administration. Password hashes never leave this module. */

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  mobile?: string;
  role: Role;
  status: string;
  lastLoginAt?: string;
  createdAt: string;
}

export interface AssignableUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface UserServiceDeps {
  users?: SheetRepository<UserRow>;
  audits?: AuditRepository;
  now?: () => number;
}

const ASSIGNABLE_ROLES: Role[] = ["super_admin", "sales_manager", "sales_executive"];

function toAdminUser(user: UserRow): AdminUser {
  return {
    id: user.user_id,
    name: user.name,
    email: user.email,
    mobile: user.mobile || undefined,
    role: user.role as Role,
    status: user.status,
    lastLoginAt: user.last_login_at || undefined,
    createdAt: user.created_at,
  };
}

function resolveUsers(deps: UserServiceDeps): SheetRepository<UserRow> {
  return deps.users ?? createUsersRepository();
}

export async function listUsers(
  principal: Principal,
  deps: UserServiceDeps = {},
): Promise<AdminUser[]> {
  assertPermission(principal, "users:read");
  const users = await resolveUsers(deps).list();
  return users
    .filter((user) => !user.archived_at)
    .map(toAdminUser)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function listAssignableUsers(
  principal: Principal,
  deps: UserServiceDeps = {},
): Promise<AssignableUser[]> {
  assertPermission(principal, "leads:read");
  const users = await resolveUsers(deps).list();
  return users
    .filter(
      (user) =>
        user.status === "active" &&
        !user.archived_at &&
        ASSIGNABLE_ROLES.includes(user.role as Role),
    )
    .map((user) => ({
      id: user.user_id,
      name: user.name,
      email: user.email,
      role: user.role as Role,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getUserForAdmin(
  principal: Principal,
  userId: string,
  deps: UserServiceDeps = {},
): Promise<AdminUser> {
  assertPermission(principal, "users:read");
  const user = await resolveUsers(deps).findById(userId);
  if (!user || user.archived_at) throw new NotFoundError("User not found");
  return toAdminUser(user);
}

export async function createUser(
  principal: Principal,
  input: UserCreateInput,
  deps: UserServiceDeps = {},
): Promise<AdminUser> {
  assertPermission(principal, "users:manage");
  const users = resolveUsers(deps);
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();

  const existing = await findByEmail(users, input.email);
  if (existing) {
    throw new ConflictError("A user with that email already exists");
  }

  const passwordHash = await hashPassword(input.password);
  const row: UserRow = {
    user_id: createId("USR"),
    name: input.name,
    email: input.email.trim().toLowerCase(),
    mobile: input.mobile,
    role: input.role,
    password_hash: passwordHash,
    password_changed_at: nowIso,
    status: "active",
    session_version: 1,
    failed_login_count: 0,
    created_at: nowIso,
    created_by: principal.id,
    updated_at: nowIso,
    updated_by: principal.id,
    version: 1,
  };

  const created = await users.create(row);
  await recordAuditEvent(
    {
      actor: principal as Principal & { email?: string },
      action: "user.created",
      entityType: "user",
      entityId: created.user_id,
      summary: "Staff account created",
      changes: { role: created.role, status: created.status },
    },
    { repository: deps.audits, now: deps.now },
  );
  return toAdminUser(created);
}

export async function updateUser(
  principal: Principal,
  userId: string,
  input: UserUpdateInput,
  deps: UserServiceDeps = {},
): Promise<AdminUser> {
  assertPermission(principal, "users:manage");
  const users = resolveUsers(deps);
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  const user = await users.findById(userId);
  if (!user || user.archived_at) throw new NotFoundError("User not found");

  if (userId === principal.id) {
    if (input.status && input.status !== "active") {
      throw new ForbiddenError("You cannot suspend your own account");
    }
    if (input.role && input.role !== principal.role) {
      throw new ForbiddenError("You cannot change your own role");
    }
  }

  const patch: Partial<UserRow> = {
    updated_at: nowIso,
    updated_by: principal.id,
  };
  if (input.name !== undefined) patch.name = input.name;
  if (input.mobile !== undefined) patch.mobile = input.mobile;
  if (input.role !== undefined) patch.role = input.role;
  if (input.status !== undefined) {
    patch.status = input.status;
    if (input.status === "suspended" || input.status === "disabled") {
      patch.session_version = Number(user.session_version ?? 0) + 1;
    }
  }
  if (input.password !== undefined) {
    patch.password_hash = await hashPassword(input.password);
    patch.password_changed_at = nowIso;
    patch.session_version = Number(user.session_version ?? 0) + 1;
    patch.failed_login_count = 0;
    patch.locked_until = "";
  }

  const updated = await users.update(user.user_id, patch);
  const changedFields = Object.keys(input).filter(
    (key) => (input as Record<string, unknown>)[key] !== undefined,
  );
  await recordAuditEvent(
    {
      actor: principal as Principal & { email?: string },
      action:
        input.password !== undefined
          ? "user.password_changed"
          : input.role !== undefined && input.role !== user.role
            ? "user.role_changed"
            : input.status !== undefined && input.status !== user.status
              ? "user.status_changed"
              : "user.updated",
      entityType: "user",
      entityId: updated.user_id,
      summary: "Staff account updated",
      changes: { fields: changedFields },
    },
    { repository: deps.audits, now: deps.now },
  );
  return toAdminUser(updated);
}
