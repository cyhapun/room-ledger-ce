import { pbkdf2, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { verifyPassword as verifyCurrentPassword } from "better-auth/crypto";

export { hashPassword } from "better-auth/crypto";

const pbkdf2Async = promisify(pbkdf2);

/** Hashes from the legacy app: `<32 hex salt>$<64 hex PBKDF2-SHA256>`. */
const LEGACY_HASH = /^([0-9a-f]{32})\$([0-9a-f]{64})$/;
const LEGACY_ITERATIONS = 100_000;

export function isLegacyHash(hash: string): boolean {
  return LEGACY_HASH.test(hash);
}

export async function verifyPassword(input: {
  hash: string;
  password: string;
}): Promise<boolean> {
  const legacy = LEGACY_HASH.exec(input.hash);
  if (legacy) {
    const [, salt, expected] = legacy;
    // The legacy app used the hex text of the salt, not the bytes it encodes.
    const actual = await pbkdf2Async(
      input.password,
      salt,
      LEGACY_ITERATIONS,
      32,
      "sha256",
    );
    return timingSafeEqual(actual, Buffer.from(expected, "hex"));
  }
  if (!/^[0-9a-f]+:[0-9a-f]+$/.test(input.hash)) {
    return false;
  }
  return verifyCurrentPassword(input);
}
