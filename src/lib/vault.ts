import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import { getEnv } from "./env";

const VERSION = "v1";
const IV_BYTES = 12;
const TAG_BYTES = 16;

export type Vault = {
  encrypt(text: string): string;
  /** Throws when the value was changed or belongs to another key. */
  decrypt(encrypted: string): string;
  /** Finds equal national IDs without decrypting them. */
  digest(value: string): string;
};

/** Encrypts national IDs, phone numbers and copies of legacy records. */
export function createVault(base64Key: string): Vault {
  const secret = Buffer.from(base64Key, "base64");
  if (secret.length !== 32) {
    throw new Error("DATA_ENCRYPTION_KEY must be 32 bytes in base64");
  }
  const derive = (purpose: string) =>
    Buffer.from(hkdfSync("sha256", secret, "", purpose, 32));
  const encryptionKey = derive("encryption");
  const digestKey = derive("digest");

  return {
    encrypt(text) {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv("aes-256-gcm", encryptionKey, iv);
      const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
      const packed = Buffer.concat([iv, cipher.getAuthTag(), body]);
      return `${VERSION}.${packed.toString("base64url")}`;
    },
    decrypt(encrypted) {
      const [version, packed] = encrypted.split(".");
      if (version !== VERSION || !packed) {
        throw new Error("Unknown encryption format");
      }
      const bytes = Buffer.from(packed, "base64url");
      const decipher = createDecipheriv(
        "aes-256-gcm",
        encryptionKey,
        bytes.subarray(0, IV_BYTES),
        { authTagLength: TAG_BYTES },
      );
      decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
      return Buffer.concat([
        decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)),
        decipher.final(),
      ]).toString("utf8");
    },
    digest(value) {
      const normalized = value.replace(/[^0-9a-z]/gi, "").toUpperCase();
      return createHmac("sha256", digestKey).update(normalized).digest("hex");
    },
  };
}

let vault: Vault | undefined;

/** The vault of this app. Scripts and tests create their own. */
export function getVault(): Vault {
  vault ??= createVault(getEnv().DATA_ENCRYPTION_KEY);
  return vault;
}
