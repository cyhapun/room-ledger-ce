# Delivery checklist

## Phase 1 — Design

- [x] T001 Specify stories, requirements, exposure boundaries and exclusions.
- [x] T002 Draft tool contracts and a paired evaluation protocol.
- [x] T003 Record owner decisions P1 and B1–B4 before implementation.

## Phase 2 — Privacy (FR1, FR5)

- [x] T004 Test old chat compatibility, scope, full outbound requests and replay.
- [x] T005 Add isolated V1.5 serialization and authorized rendering.

## Phase 3 — Analytics (FR3)

- [x] T006 Trace approved metrics to domain services and write fixture tests.
- [x] T007 Implement bounded read tools and validate results in every mode.

## Phase 4 — Dialogue (FR2, FR4, FR5)

- [x] T008 Test draft resumption, changed intent, stale state and confirmations.
- [x] T009 Integrate the composer and scoped memory. Check mobile and desktop.

## Phase 5 — Evaluation (FR6)

- [x] T010 Freeze the case manifest and expected outcomes. Run local checks.
- [ ] T011 Execute the remaining paired batches. Synthetic Staging was verified and the final batch paused on Gemini HTTP 429.

## Phase 6 — Review (FR1–FR6)

- [x] T012 Audit provider payloads, access and regression results. Report gaps.
- [x] T013 Present evidence to the owner with the PR open. Keep Production unchanged.
