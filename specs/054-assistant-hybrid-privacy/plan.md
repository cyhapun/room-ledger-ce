# Delivery plan

Phase 1 is a documentation checkpoint. The [owner review](review.md) gates
the remaining work. No deployment or production change follows from this plan.

## Phase 2 — Isolated provider payloads

Extend the mode contract in privacy and history without reinterpreting existing
stored values. Reuse the V2 reference registry and encrypted history. Keep
server authorization on every read and render. Project each allowed field
before Gemini receives a request. Verify all paths listed in the
[data policy](data-policy.md). Preserve the existing Staging guard and quota
controls. Confirm persistence compatibility before considering schema changes.

## Phase 3 — Read tools

Gemini chooses tools from purpose descriptions and their input schemas.
Offer the same operations across evaluation modes with mode-specific output.
Restrict queries to authorized, named metrics and bounded filters. Reject
arbitrary SQL, source identifiers, unsupported dimensions and invalid periods.

| Proposed tool   | Input                                                   | Server result                                                   |
| --------------- | ------------------------------------------------------- | --------------------------------------------------------------- |
| query_records   | Metric, period, room scope, order, limit                | Ordered rows, matching count, unit, truncation and tie metadata |
| aggregate       | Metric, filters, grouping, count, sum, min, max or mean | Value, population, unit, rounding basis and missing-data status |
| compare_periods | Metric, two explicit intervals and common filters       | Both values, absolute change and percentage where defined       |

Use the approved dashboard and ledger definitions. Apply filters before
aggregation and ranking. Aggregates cover the full authorized selection unless
the user explicitly chooses a subset. A zero baseline has no percentage change.
Keep exact amounts internally. Confirm rounding against domain conventions.
Use the existing guidance tool for rule questions. No new accounting rules.

## Phase 4 — Conversation and controls

Keep one Vietnamese composer with mentions, manual masking and preview.
Store minimal authorized state for selected entities, period, corrected reading,
filter and active draft separately from recent text. Keep up to ten exchanges in V1.5. Preserve the retention period and the other mode windows. A side question leaves a valid draft intact.
Revalidate after a topic change. Superseded drafts lose confirmation eligibility.
Only an explicit UI action can confirm the exact current draft.

## Phases 5 and 6 — Evaluation and review

Run the [evaluation protocol](evaluation.md). Review provider boundaries,
cost, access, regression results and outstanding limitations with the owner.
Keep the PR open. Production requires a separate decision.

## Constitution check

Reuse existing services, credentials and permission gates. No new dependency,
paid tier, migration, destructive operation or production data access proposed.
Write contract and billing regression tests before implementation.
