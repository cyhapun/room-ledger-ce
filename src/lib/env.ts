import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url({ protocol: /^https?$/ }),
  DATA_ENCRYPTION_KEY: z.base64().length(44),
  /** The account on invoices. Without all four there is no QR code. */
  BANK_CODE: z
    .string()
    .regex(/^\d{6}$/)
    .optional(),
  BANK_NAME: z.string().min(1).optional(),
  BANK_ACCOUNT_NUMBER: z
    .string()
    .regex(/^[0-9A-Z]{1,19}$/i)
    .optional(),
  BANK_ACCOUNT_HOLDER: z.string().min(1).optional(),
});

export type Env = z.infer<typeof envSchema>;

let env: Env | undefined;

/** Reads the environment on first use so builds do not need secrets. */
export function getEnv(): Env {
  if (!env) {
    const result = envSchema.safeParse(process.env);
    if (!result.success) {
      throw new Error(
        `Invalid environment:\n${z.prettifyError(result.error)}\nSee .env.example.`,
      );
    }
    env = result.data;
  }
  return env;
}

/** The account tenants transfer to, or null when it is not set up. */
export function getBankAccount() {
  const env = getEnv();
  const {
    BANK_CODE: bankCode,
    BANK_NAME: bankName,
    BANK_ACCOUNT_NUMBER: accountNumber,
    BANK_ACCOUNT_HOLDER: holder,
  } = env;
  return bankCode && bankName && accountNumber && holder
    ? { bankCode, bankName, accountNumber, holder }
    : null;
}
