import { hkdfSync } from "node:crypto";
import { getEnv } from "./env";
import { createVault } from "./vault";

// Each login gets its own key. URLs never contain the entered name.
export function privateSearch(
  sessionId: string,
  secret = getEnv().BETTER_AUTH_SECRET,
) {
  const key = hkdfSync(
    "sha256",
    secret,
    sessionId,
    "room-ledger/list-search",
    32,
  );
  const vault = createVault(Buffer.from(key).toString("base64"));
  return {
    encode(text: string) {
      return vault.encrypt(
        JSON.stringify({
          text: text.trim().slice(0, 120),
          until: Date.now() + 1800000,
        }),
      );
    },
    read(q: string | string[] | undefined): string {
      if (typeof q !== "string" || q.length > 1800 || !/^v1\.[\w-]+$/.test(q))
        return "";
      try {
        const value = JSON.parse(vault.decrypt(q));
        return value.until > Date.now() && typeof value.text === "string"
          ? value.text
          : "";
      } catch {
        // A link from an expired login behaves like an unfiltered list.
        return "";
      }
    },
  };
}
