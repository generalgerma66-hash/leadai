import { describe, expect, it } from "vitest";

import { ForbiddenError } from "@/lib/errors";
import { assertAnyPermission, assertPermission, can, requireScope } from "@/lib/auth/guards";

describe("authorisation guards", () => {
  it("allows permitted actions", () => {
    const principal = { id: "USR_1", role: "sales_manager" as const };
    expect(can(principal, "leads:assign")).toBe(true);
    expect(() => assertPermission(principal, "leads:assign")).not.toThrow();
  });

  it("throws when a permission is missing", () => {
    const principal = { id: "USR_2", role: "sales_executive" as const };
    expect(can(principal, "leads:assign")).toBe(false);
    expect(() => assertPermission(principal, "leads:assign")).toThrow(ForbiddenError);
  });

  it("accepts any of several permissions", () => {
    const principal = { id: "USR_3", role: "content_editor" as const };
    expect(() =>
      assertAnyPermission(principal, ["blog:publish", "blog:write"]),
    ).not.toThrow();
    expect(() => assertAnyPermission(principal, ["users:manage", "audit:read"])).toThrow(
      ForbiddenError,
    );
  });

  it("derives row scope from the role", () => {
    expect(requireScope({ id: "USR_4", role: "sales_executive" })).toEqual({
      kind: "assigned",
      userId: "USR_4",
    });
    expect(requireScope({ id: "USR_5", role: "super_admin" })).toEqual({ kind: "all" });
  });
});
