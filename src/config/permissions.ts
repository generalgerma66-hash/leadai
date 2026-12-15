/**
 * Roles, permissions and the role -> permission matrix.
 *
 * This is the single source of truth for authorisation. The UI may import it for
 * cosmetic hiding, but every server action and query must enforce permissions
 * here (and apply data scoping in the service layer).
 */

export const ROLES = [
  "super_admin",
  "seo_manager",
  "content_editor",
  "sales_manager",
  "sales_executive",
  "audiologist_reviewer",
] as const;

export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  "users:read",
  "users:manage",
  "leads:read",
  "leads:write",
  "leads:assign",
  "leads:convert",
  "leads:export",
  "privacy:manage",
  "customers:read",
  "customers:write",
  "pipeline:read",
  "pipeline:write",
  "followups:read",
  "followups:write",
  "appointments:read",
  "appointments:write",
  "products:read",
  "products:write",
  "products:publish",
  "brands:read",
  "brands:write",
  "categories:read",
  "categories:write",
  "locations:read",
  "locations:write",
  "locations:publish",
  "blog:read",
  "blog:write",
  "blog:publish",
  "pages:read",
  "pages:write",
  "pages:publish",
  "media:read",
  "media:write",
  "keywords:read",
  "keywords:write",
  "seo:read",
  "seo:write",
  "content:review",
  "analytics:read",
  "analytics:export",
  "settings:read",
  "settings:write",
  "audit:read",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  super_admin: PERMISSIONS,
  seo_manager: [
    "products:read",
    "brands:read",
    "categories:read",
    "locations:read",
    "locations:publish",
    "blog:read",
    "blog:write",
    "blog:publish",
    "pages:read",
    "pages:publish",
    "media:read",
    "media:write",
    "keywords:read",
    "keywords:write",
    "seo:read",
    "seo:write",
    "analytics:read",
    "analytics:export",
    "settings:read",
  ],
  content_editor: [
    "products:read",
    "products:write",
    "brands:read",
    "brands:write",
    "categories:read",
    "categories:write",
    "locations:read",
    "locations:write",
    "blog:read",
    "blog:write",
    "pages:read",
    "pages:write",
    "media:read",
    "media:write",
    "keywords:read",
    "seo:read",
  ],
  sales_manager: [
    "leads:read",
    "leads:write",
    "leads:assign",
    "leads:convert",
    "leads:export",
    "privacy:manage",
    "customers:read",
    "customers:write",
    "pipeline:read",
    "pipeline:write",
    "followups:read",
    "followups:write",
    "appointments:read",
    "appointments:write",
    "analytics:read",
    "analytics:export",
    "settings:read",
  ],
  sales_executive: [
    "leads:read",
    "leads:write",
    "leads:convert",
    "customers:read",
    "customers:write",
    "pipeline:read",
    "followups:read",
    "followups:write",
    "appointments:read",
    "appointments:write",
  ],
  audiologist_reviewer: [
    "products:read",
    "products:publish",
    "brands:read",
    "categories:read",
    "locations:read",
    "locations:publish",
    "blog:read",
    "blog:publish",
    "pages:read",
    "pages:publish",
    "media:read",
    "appointments:read",
    "content:review",
  ],
};

export function getRolePermissions(role: Role): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

export function roleHasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/** Resources whose row visibility is limited for non-manager sales roles. */
export const SCOPED_RESOURCES = [
  "leads",
  "customers",
  "followups",
  "appointments",
] as const;

export type ScopedResource = (typeof SCOPED_RESOURCES)[number];

export type ScopeFilter =
  | { kind: "all" }
  | { kind: "assigned"; userId: string }
  | { kind: "none" };

/**
 * Returns the row-level scope for a role on a scoped resource.
 * Services must apply this filter to every list/detail query.
 */
export function getScopeFor(role: Role, userId: string): ScopeFilter {
  switch (role) {
    case "super_admin":
    case "sales_manager":
      return { kind: "all" };
    case "sales_executive":
      return { kind: "assigned", userId };
    default:
      return { kind: "none" };
  }
}
