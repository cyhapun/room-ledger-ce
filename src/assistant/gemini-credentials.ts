import { z } from "zod";

export function geminiBackupKey(
  access: "live" | "staging",
  primary: string,
  env: NodeJS.ProcessEnv,
) {
  const stagingBackup = env.GEMINI_API_KEY_BACKUP?.trim();
  const backup =
    access === "live"
      ? env.ASSISTANT_LIVE_GEMINI_API_KEY_BACKUP?.trim()
      : stagingBackup;
  if (!backup || backup === primary) return undefined;
  if (
    access === "live" &&
    (backup === env.GEMINI_API_KEY?.trim() || backup === stagingBackup)
  )
    return undefined;
  return backup;
}

const credentialFailure = z.object({
  error: z.object({
    details: z.array(
      z.object({
        "@type": z.string(),
        reason: z.string(),
      }),
    ),
  }),
});

async function rejectedCredential(response: Response) {
  if (![400, 401, 403].includes(response.status)) return false;
  const payload = await response
    .clone()
    .json()
    .catch(() => null);
  const parsed = credentialFailure.safeParse(payload);
  return !!parsed.data?.error.details.some(
    (detail) =>
      detail["@type"] === "type.googleapis.com/google.rpc.ErrorInfo" &&
      (detail.reason === "API_KEY_INVALID" ||
        detail.reason === "API_KEY_EXPIRED"),
  );
}

/** Keep failover scoped to one turn. Quota and permission failures stay visible. */
export function geminiCredentialTransport(
  primary: string,
  backup: string | undefined,
  consumeQuota: () => void,
  transport: typeof fetch = fetch,
): typeof fetch {
  if (!backup || backup === primary) return transport;
  let recovered = false;
  return async (input, init) => {
    if (
      typeof input !== "string" ||
      !input.startsWith("https://generativelanguage.googleapis.com/")
    ) {
      throw new Error("Unexpected Gemini endpoint");
    }
    const withBackup = () => {
      const headers = new Headers(init?.headers);
      headers.set("x-goog-api-key", backup);
      return transport(input, { ...init, headers, redirect: "error" });
    };
    if (recovered) return withBackup();
    const response = await transport(input, init);
    if (!(await rejectedCredential(response))) return response;
    consumeQuota();
    recovered = true;
    return withBackup();
  };
}
