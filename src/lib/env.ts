import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url({ protocol: /^https?$/ }),
  DATA_ENCRYPTION_KEY: z.base64().length(44),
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
