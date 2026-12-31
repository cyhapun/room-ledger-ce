# Tasks — Assistant Privacy V2

## Phase 1 — Design

- [x] Review the constitution, existing Spec 052 and the current assistant data flow.
- [x] Draft the reference registry, lifecycle, prompt and existing tool contracts.
- [x] Draft the three-mode evaluation protocol and review questions.
- [x] Review the design with the owner.


## Phase 2 — Registry

- [x] Implement typed reference issuance, revision binding and scoped resolution.
- [x] Verify expiry, missing snapshots after deletion, reopening, stale records and rejection paths in registry unit tests.

## Phase 3 — Tools

- [x] Add field-level provider schemas for existing tools and active state.
- [x] Verify correct values and authorization for display and draft preparation.

## Phase 4 — Conversation and UI

- [x] Integrate V2 history, mode selection, request construction and rendering. Save the registry snapshot in the encrypted, revision-checked conversation write and test database deletion.
- [ ] Exercise V2 expiry and the confirmation flow in the Staging browser.
- [x] Preserve Disabled and V1 behavior within Staging.

## Phase 5 — Evaluation

- [x] Materialize the 100 planned cases and deterministic fixture assertions.
- [ ] Complete cases 55–94 and long chats after rate limits. Exercise comparable conversational cases through Gemini on Staging within quota.
- [x] Publish interim measured quality, leakage checks, elapsed time and usage where available.

## Phase 6 — Security and readiness review

- [ ] Review the outbound boundary, reference access and confirmation workflow.
- [ ] Resolve residual free-text and provider-policy questions before any activation with real data.
