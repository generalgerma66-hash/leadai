import { describe, expect, it } from "vitest";

import { hashPassword, verifyPassword } from "@/lib/auth/password";

describe("password hashing", () => {
  it("hashes and verifies a password", async () => {
    const hash = await hashPassword("correct horse battery staple");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(hash.split("$")).toHaveLength(6);
    await expect(verifyPassword("correct horse battery staple", hash)).resolves.toBe(true);
    await expect(verifyPassword("wrong password", hash)).resolves.toBe(false);
  });

  it("uses a unique salt each time", async () => {
    const first = await hashPassword("same-password-123");
    const second = await hashPassword("same-password-123");
    expect(first).not.toBe(second);
    await expect(verifyPassword("same-password-123", first)).resolves.toBe(true);
    await expect(verifyPassword("same-password-123", second)).resolves.toBe(true);
  });

  it("rejects short passwords", async () => {
    await expect(hashPassword("short")).rejects.toThrow(/at least 12/);
  });

  it("returns false for malformed hashes", async () => {
    await expect(verifyPassword("anything", "not-a-hash")).resolves.toBe(false);
    await expect(verifyPassword("anything", "scrypt$bad")).resolves.toBe(false);
    await expect(verifyPassword("anything", "scrypt$x$8$1$c2FsdA==$aGFzaA==")).resolves.toBe(
      false,
    );
  });
});
