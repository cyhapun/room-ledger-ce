import { describe, expect, it } from "vitest";
import { hashPassword, isLegacyHash, verifyPassword } from "./password";

// Produced by hash_password() in core/security.py of the legacy app.
const LEGACY_HASH =
  "00112233445566778899aabbccddeeff$f127cedbb10f5ecc65a7a99b895aef3265707153e39080c7edfbb2acb526fbaa";

describe("verifyPassword", () => {
  it("accepts a legacy hash with the right password", async () => {
    expect(
      await verifyPassword({ hash: LEGACY_HASH, password: "mật khẩu cũ" }),
    ).toBe(true);
  });

  it("rejects a legacy hash with the wrong password", async () => {
    expect(await verifyPassword({ hash: LEGACY_HASH, password: "sai" })).toBe(
      false,
    );
  });

  it("accepts a current hash and does not treat it as legacy", async () => {
    const hash = await hashPassword("a new password");
    expect(isLegacyHash(hash)).toBe(false);
    expect(await verifyPassword({ hash, password: "a new password" })).toBe(
      true,
    );
    expect(await verifyPassword({ hash, password: "other" })).toBe(false);
  });

  it.each(["", "plain", "$", "abc$def", `${LEGACY_HASH}00`])(
    "rejects the malformed hash %j",
    async (hash) => {
      expect(await verifyPassword({ hash, password: hash })).toBe(false);
    },
  );
});
