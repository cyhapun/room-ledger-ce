# Plan and analysis

Use src/assistant for a closed intent registry, validated proposals, deterministic
transitions and catalog. A server action obtains a fresh actor and environment
on every call. Store one bounded encrypted envelope per short thread with an
owner FK, expiry, monotonic revision and row lock. Bind ciphertext to owner,
thread and revision. Tests use disposable PGlite and existing browser fixtures.
The model has no write tool, credentials in client code or raw history input.
No additional runtime dependency or vector database. Measure retrieval separately
from workflow accuracy. Preserve the established role checks, vault and billing
functions. New assumptions are limited to synthetic fixtures and limits.
Migration is additive. Verify on Staging only after authorization. Stop before
production. Revisit scheduled physical expiry, backup retention, actual calendar
rules and provider eligibility before enabling real conversations.
