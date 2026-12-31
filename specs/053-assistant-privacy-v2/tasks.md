# Tasks — Assistant Privacy V2

## Phase 1 — Design

- [x] Review the constitution, existing Spec 052 and the current assistant data flow.
- [x] Draft the reference registry, lifecycle, prompt and existing tool contracts.
- [x] Draft the three-mode evaluation protocol and review questions.
- [x] Review the design with the owner.


## Phase 2 — Registry

- [ ] Implement typed reference issuance, revision binding and scoped resolution.
- [ ] Verify expiry, deletion, forced refetch, stale records and rejection paths.

## Phase 3 — Tools

- [ ] Add field-level provider schemas for existing tools and active state.
- [ ] Verify correct values and authorization for display and draft preparation.

## Phase 4 — Conversation and UI

- [ ] Integrate V2 history, mode selection, request construction and rendering.
- [ ] Preserve Disabled and V1 behavior within Staging.

## Phase 5 — Evaluation

- [ ] Materialize the 100 planned cases and deterministic fixture assertions.
- [ ] Exercise comparable conversational cases through Gemini on Staging within quota.
- [ ] Publish measured quality, leakage checks, elapsed time and usage where available.

## Phase 6 — Security and readiness review

- [ ] Review the outbound boundary, reference access and confirmation workflow.
- [ ] Resolve residual free-text and provider-policy questions before any activation with real data.
