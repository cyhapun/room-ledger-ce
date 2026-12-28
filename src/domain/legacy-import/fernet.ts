import { createDecipheriv, createHmac, timingSafeEqual } from "node:crypto";

// Fernet: version (1) | timestamp (8) | IV (16) | AES-128-CBC text | HMAC (32).
// https://github.com/fernet/spec/blob/master/Spec.md

/** Every Fernet token starts with the byte 0x80 and a recent timestamp. */
export function isFernetToken(value: string): boolean {
  return /^gAAAA[\w-]+={0,2}$/.test(value);
}

export function decryptFernet(token: string, base64Key: string): string {
  const key = Buffer.from(base64Key, "base64url");
  if (key.length !== 32) {
    throw new Error("The legacy encryption key must be 32 bytes in base64");
  }
  const bytes = Buffer.from(token, "base64url");
  const signed = bytes.subarray(0, -32);
  const expected = createHmac("sha256", key.subarray(0, 16))
    .update(signed)
    .digest();
  const signature = bytes.subarray(-32);
  if (
    signature.length !== expected.length ||
    !timingSafeEqual(signature, expected)
  ) {
    throw new Error("The legacy encryption key does not match the data");
  }
  const decipher = createDecipheriv(
    "aes-128-cbc",
    key.subarray(16),
    signed.subarray(9, 25),
  );
  return Buffer.concat([
    decipher.update(signed.subarray(25)),
    decipher.final(),
  ]).toString("utf8");
}
