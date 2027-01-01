-- Apply only to the isolated demo database. No changes to ledger tables.
CREATE TABLE IF NOT EXISTS public.demo_assistant (
  scope text PRIMARY KEY,
  expires_at timestamptz NOT NULL,
  used integer NOT NULL DEFAULT 0 CHECK (used >= 0),
  payload text CHECK (payload LIKE 'v1.%' AND length(payload) <= 2000000)
);
CREATE INDEX IF NOT EXISTS demo_assistant_expiry ON public.demo_assistant(expires_at);
