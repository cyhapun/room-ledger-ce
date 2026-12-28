import { describe, expect, it } from "vitest";
import { decryptFernet, isFernetToken } from "./fernet";

// The published test vector of the Fernet specification.
const key = "cw_0x689RpI-jtRR7oE8h_eQsKImvJapLeSbXpwF4e4=";
const token =
  "gAAAAAAdwJ6wAAECAwQFBgcICQoLDA0ODy021cpGVWKZ_eEwCGM4BLLF_5CV9dOPmrhuVUPgJobwOz7JcbmrR64jVmpU4IwqDA==";

describe("Fernet", () => {
  it("decrypts the published example", () => {
    expect(decryptFernet(token, key)).toBe("hello");
  });

  it("refuses another key", () => {
    const wrong = Buffer.alloc(32).toString("base64url");
    expect(() => decryptFernet(token, wrong)).toThrow("does not match");
  });

  it("tells tokens from plain text", () => {
    expect(isFernetToken(token)).toBe(true);
    expect(isFernetToken("001234567890")).toBe(false);
  });
});
