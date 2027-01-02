# Implementation backlog · Pending approval

## Phase 1 · Inventory

- [x] T001 [US1] Map guide, rule, case and prompt sources to the import contract.
- [x] T002 [US1] Review obsolete instructions and missing references with the owner.
- [x] T003 [US2] Capture deterministic baseline and retrieval cost using synthetic fixtures.

## Phase 2 · Storage

- [x] T004 [US1] Test constraints and create additive schema under src/db.
- [x] T005 [US1] Implement private dry run, transactional import and digest verification.
- [x] T006 [US1] Test replay, partial failure, wrong target and concurrent edits.
- [x] T007 [US4] Validate encrypted local restore with the fictional fixture before hosted qualification.
- [ ] T024 [US4] Verify the hosted backup format and restore with both knowledge tables on isolated Staging. Offer a starter library when the admin experience is available.
- [ ] T025 [US4] Bind the hosted importer to the verified installation identity before connecting to a hosted database.

## Phase 3 · Retrieval

- [x] T008 [US2] Replace static catalog lookup in src/assistant/tools.ts and adapt retrieve.ts.
- [x] T009 [US2] Integrate state rules and provider limits in guidance.ts and llm.ts.
- [x] T010 [US2] Update privacy adapters and history.ts. Cover the database path in offline mock evaluations while retaining the static baseline script.
- [x] T011 [US2] Test dynamic topics, missing rules, disabled revisions and stale confirmations.

## Phase 4 · Administration

- [x] T012 [US3] Add administrator-only routes, actions, validation and audit events.
- [x] T013 [US3] Implement Vietnamese editor, search, preview and version comparison.
- [x] T014 [US3] Verify publish, disable, archive, restore and stale edit handling.

## Phase 5 · Staging

- [ ] T015 [US4] Apply schema to approved synthetic environment and import synthetic equivalents.
- [ ] T016 [US2] Run parity cases, history, role, quota and tool safety checks.
- [ ] T017 [US3] Test browser workflows, trial isolation and metadata exposure.
- [ ] T018 [US4] Compare results and costs against baseline and submit the release report.

## Phase 6 · Production

- [ ] T019 [US4] Verify recovery and prepare approved schema release and baseline handoff.
- [ ] T020 [US1] After authorization, migrate schema and import reviewed content privately.
- [ ] T021 [US2] Reconcile IDs and digests, activate and verify read-only health checks.
- [ ] T022 [US4] Retire embedded runtime content, scan CE and verify ordinary deployment.
- [ ] T023 [US4] Verify next backup, isolated restore and cost report.
