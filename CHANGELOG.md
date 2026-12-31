# Release history

## 1.4.2 — Unreleased

Fix a false positive in the V2 privacy test when the current month matches
the protected billing period. No runtime changes.

## 1.4.1 — 2027-01-01

Allow a separate optional Gemini backup for the designated administrator
when the live primary credential is explicitly rejected as invalid or expired.

## 1.4.0

Add a staff-only assistant rehearsal on synthetic deployments. Migration
0015 creates private encrypted rehearsal history. The web application has
Gemini support on the synthetic deployment. Confirmed actions can write
monthly readings and invoices to the synthetic Staging ledger.
The rehearsal has a responsive transcript, conversation history, persistent
composer and visible workflow status.

## 1.3.1 — 2026-12-30

Update README navigation.

## 1.3.0 — 2026-12-30

Offer a read-only tour of synthetic records on Staging. Restrict visitor sessions to the demo environment, protect staff session details and keep the live hostname out of public links.

## 1.2.1 — 2026-12-30

Document the transition from Rental Management to Room Ledger and clarify the local setup example. Documentation only.

## 1.2.0 — 2026-12-30

Serve the backup homepage and privacy policy on the main host. Check
anonymous access to private records and public pages before and after release.

## 1.1.0 — 2026-12-30

Require an explanation for meter handover gaps. Restore cancelled readings in order from the first managed period, including migrated contracts. Review rent, deposit, waived utilities and unusually high consumption at checkout. Save the choices in the audit log. Track promised and received deposits separately. Apply migration 0013 before serving this release. It adds a nullable agreement amount without changing existing balances.

## 1.0.3 — 2026-12-29

Allow the queue to manage the reservation label on pull requests.
Ordinary issue access is read-only.

## 1.0.2 — 2026-12-29

Reserve Staging for one PR across CI runs. Check ownership before merging
and hand off to the oldest eligible PR on release. No schema changes.

## 1.0.1 — 2026-12-29

Guard local pushes and check the exact PR, CI result, Staging deployment,
protected login and release version before merging. No migrations.

## 1.0.0 — 2026-12-29

First tagged baseline for the existing ledger. Includes contract charts,
separate Staging identification, browser checks in CI, candidate promotion,
protected gateway checks and sanitized request failure events.
No database migrations or billing changes.
