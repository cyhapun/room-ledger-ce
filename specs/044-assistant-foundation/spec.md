# 044 — Assistant foundation

## Scope and clarifications

Phase 0 proves Vietnamese multi-turn behavior with fixed synthetic cases. No tool can
read rental records, issue a bill, save a real meter reading or accept a payment.
The only persistent records are private assistant rehearsal sessions. Use a
staff-only lab on the synthetic deployment. Real entry, global quick access,
corrections and standalone meter storage belong to Phase 1.

## Stories and acceptance

1. A writer asks for an invoice. Identify one room, check occupancy, existing
   invoice, billing cycle, initial month, early issue and readings before asking
   for missing information. Reuse the billing module. Never infer a missing number.
2. A writer supplies a reading. Offer reading only or reading with invoice.
   Warn about high usage. Stop on falling readings and direct replacements to
   the existing workflow. Show the exact synthetic preview. Require a separate
   button, even after a warning is acknowledged. Plain text cannot approve.
3. Revisions invalidate previous buttons. Recheck context on confirmation.
   Reject stale tabs, expired drafts, replays and cross-account requests.
   Allow pause by starting another conversation and resume by selecting the old one.
4. Keep encrypted history per account for at most 30 days from thread creation.
   Allow manual removal. Expired history is inaccessible and swept on use.
   Conversation removal never affects a financial record.
5. Keep instructions versioned and examples separate from held-out tests.
   Compare offline retrieval variants. Restrict optional Gemini evaluation
   to curated synthetic inputs, disabled by default, with a bounded request budget.
6. Production and guests have no assistant access. Test at 375 and 1280 px.
   No paid services, production migration, deployment or real tenant data.
