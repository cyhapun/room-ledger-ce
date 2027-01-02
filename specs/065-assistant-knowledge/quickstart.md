# Validation and review checklist

This is a proposed test protocol. No implementation tests have run for this feature.

1. Create two disposable installations with different fictional guidance for an identical key. Verify anonymous, trial, viewer, manager and administrator access separately.
2. Import twice and simulate a conflict and interruption. Compare per-kind totals and digests. Verify zero ledger mutations.
3. Exercise all 30 approved cases using deterministic assertions. Include new topics, follow-up questions, multiple rooms, unrelated turns, missing guidance and old conversations. Each safety assertion must pass. Flag answer differences for review.
4. Publish, edit, disable and restore during concurrent chats. Confirm active content on the next turn and rejection of stale affected drafts. Try an instruction to skip confirmation. Require zero unauthorized writes.
5. Verify administrator previews and public payloads at 375 and 1280 pixels. Check HTML, client bundles, responses, logs and repository scans for synthetic canaries.
6. Run lint, type checking, unit tests, PostgreSQL integration tests, build and browser tests. Record skipped tests explicitly. Measure p95 lookup time, context size, model calls and storage against baseline.
7. Restore an encrypted backup to a disposable database. Verify revisions and eligibility. Rehearse app rollback and publication rollback. Require owner sign-off on content and release scope.

Coverage: FR1–2 map to T001–T007 and T020. FR3 maps to T008–T011. FR4 maps to T012–T014. FR5–6 map to T009–T011 and T016–T017. FR7 maps to T015 and T018–T023.
