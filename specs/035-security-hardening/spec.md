# Pre-production security hardening

## Goals and constraints

Keep the ledger private behind Vercel. Protect account access and private
documents on mobile and desktop. Only synthetic data may be used. Preserve
existing login and billing behavior. No paid features, provider account
changes, customer imports or live rollouts. Enrollment in a second factor is
explicit and optional. The owner keeps recovery codes offline.

## Plan and acceptance

- Add per-response script nonces, explicit browser policies and private
  caching. Keep print, invoice sharing, image previews and theme switching.
- Keep raw list searches out of URLs. Bind short-lived searches to a session.
- Normalize new JPEG uploads on the server. Preserve existing encrypted files.
- Provide self-service session review and revocation and optional authenticator
  enrollment. Check sign-in, recovery, wrong codes, role changes and locking.
- Limit the demo runtime database role, separate migration privileges, keep
  audit records append-only for that role and verify backup restore compatibility.
- Check dependencies, CI permissions, secrets, recovery documentation and the
  free-plan constraints. Leave unrelated and live resources unchanged.
- Run focused checks, full local and CI tests, then validate the protected
  demo with synthetic fixtures at phone and desktop sizes before handover.
