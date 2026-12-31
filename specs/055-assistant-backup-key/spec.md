# Gemini backup credential for Staging

Keep the current primary credential in `GEMINI_API_KEY`. An optional server-side `GEMINI_API_KEY_BACKUP` supports credential rotation.

If Gemini explicitly identifies an invalid or expired API key, retry once
with the backup and use it for the rest of that turn. Count the retry against
the existing request budget. Keep quota responses, failures affecting the
provider and permission errors on their existing paths. Both credentials
stay server-side. Preserve the synthetic host and database access guard.

Test the primary path, explicit credential rejection, equal or missing keys,
permission failures and HTTP 429. Verify no retry occurs for a rate limit.

Create the backup in the same Google Cloud project as the primary. This
preserves project scope for in-flight Gemini turns and shares the existing
quota. No key is stored in source control or surfaced in the UI.
