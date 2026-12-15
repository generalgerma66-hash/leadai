import { describe, expect, it } from "vitest";

import {
  PERMISSIONS,
  ROLES,
  getRolePermissions,
  getScopeFor,
  roleHasPermission,
} from "@/config/permissions";

describe("permissions matrix", () => {
  it("gives super_admin every permission", () => {
    for (const permission of PERMISSIONS) {
      expect(roleHasPermission("super_admin", permission)).toBe(true);
    }
  });

  it("only references known permissions for every role", () => {
    const known = new Set<string>(PERMISSIONS);
    for (const role of ROLES) {
      for (const permission of getRolePermissions(role)) {
        expect(known.has(permission)).toBe(true);
      }
    }
  });

  it("prevents sales executives from assigning or exporting leads", () => {
    expect(roleHasPermission("sales_executive", "leads:assign")).toBe(false);
    expect(roleHasPermission("sales_executive", "leads:export")).toBe(false);
    expect(roleHasPermission("sales_executive", "leads:write")).toBe(true);
  });

  it("limits content editors to drafting, not publishing", () => {
    expect(roleHasPermission("content_editor", "blog:write")).toBe(true);
    expect(roleHasPermission("content_editor", "blog:publish")).toBe(false);
    expect(roleHasPermission("content_editor", "users:manage")).toBe(false);
  });

  it("requires the audiologist reviewer for claim approval", () => {
    expect(roleHasPermission("audiologist_reviewer", "content:review")).toBe(true);
    expect(roleHasPermission("seo_manager", "content:review")).toBe(false);
    expect(roleHasPermission("content_editor", "content:review")).toBe(false);
  });
});

describe("data scoping", () => {
  it("scopes sales executives to their own rows", () => {
    expect(getScopeFor("sales_executive", "USR_1")).toEqual({
      kind: "assigned",
      userId: "USR_1",
    });
  });

  it("gives managers and admins full scope", () => {
    expect(getScopeFor("sales_manager", "USR_1")).toEqual({ kind: "all" });
    expect(getScopeFor("super_admin", "USR_1")).toEqual({ kind: "all" });
  });

  it("denies scoped access to unrelated roles", () => {
    expect(getScopeFor("content_editor", "USR_1")).toEqual({ kind: "none" });
  });
});
