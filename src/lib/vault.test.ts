import { describe, expect, it } from "vitest";
import { createVault } from "./vault";

const key = Buffer.alloc(32, 1).toString("base64");
const vault = createVault(key);
const other = createVault(Buffer.alloc(32, 2).toString("base64"));

describe("vault", () => {
  it("decrypts what it encrypted, and never repeats itself", () => {
    const encrypted = vault.encrypt("Số 000000000001");
    expect(encrypted).not.toContain("000000000001");
    expect(vault.decrypt(encrypted)).toBe("Số 000000000001");
    expect(vault.encrypt("Số 000000000001")).not.toBe(encrypted);
  });

  it("refuses another key, changed text and unknown formats", () => {
    const encrypted = vault.encrypt("secret");
    expect(() => other.decrypt(encrypted)).toThrow();
    const changed =
      encrypted.slice(0, 10) +
      (encrypted[10] === "A" ? "B" : "A") +
      encrypted.slice(11);
    expect(() => vault.decrypt(changed)).toThrow();
    expect(() => vault.decrypt("secret")).toThrow("Unknown encryption format");
  });

  it("does the same for files", () => {
    const photo = Buffer.from([0xff, 0xd8, 0xff, 0, 1, 2]);
    const encrypted = vault.encryptBytes(photo);
    expect(encrypted.includes(photo)).toBe(false);
    expect(vault.decryptBytes(encrypted)).toEqual(photo);
    expect(() => other.decryptBytes(encrypted)).toThrow();
  });

  it("gives equal IDs one digest, per key", () => {
    expect(vault.digest("001 234")).toBe(vault.digest("001234"));
    expect(vault.digest("001234")).not.toBe(vault.digest("001235"));
    expect(vault.digest("001234")).not.toBe(other.digest("001234"));
  });

  it("refuses a short key", () => {
    expect(() => createVault("c2hvcnQ=")).toThrow("32 bytes");
  });
});
