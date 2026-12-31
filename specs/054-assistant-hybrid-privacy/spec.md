# 054 — Hybrid assistant privacy (V1.5)

**Draft for owner review.** Phase 1 covers documentation only. The baseline is
[Privacy V2](../053-assistant-privacy-v2/spec.md) at f67d897. V1.5 is an
experimental fourth mode for synthetic Staging conversations. Its name describes
the data exposure relative to V1 and V2. Existing chats retain their modes.

## User stories and acceptance

1. **P1 — Ask naturally.** An authorized editor selects a room mention and
   enters a reading in the same message. The preview shows the room reference
   and exact reading. A manually hidden span stays hidden after reload and retry.
   The response shows the authorized room label. An ambiguous mention needs
   selection before it can identify a record.
2. **P1 — Continue after an interruption.** Start an early January invoice for
   synthetic room 8, accept early preparation, enter 1,111 against 2,066,
   ask an unrelated question, then correct the reading to 2,111. Resume the
   same draft with 45 kWh. A changed room or period invalidates incompatible
   inputs and approvals. A bare number with two plausible meanings warrants
   one focused question. No automatic creation or forced cancellation.
3. **P1 — Avoid duplicates.** A room has a paid December invoice and an
   unpaid January invoice. An unspecific request exposes both relevant
   statuses. A follow-up for January returns the existing bill and cannot
   create a duplicate.
4. **P2 — Explore the ledger.** Ask for all unpaid rooms, the three highest
   balances, then compare periods. Preserve the filter when appropriate.
   Distinguish room count from invoice count. Include units and period basis.
   Missing records and a measured zero are distinct outcomes.

## Requirements

- FR1. Enforce the [data policy](data-policy.md) across all provider calls.
  Keep mode and references isolated by account and conversation.
- FR2. Preserve mentions, manual masking and message preview. Allow direct
  numeric input. No additional model or server rewrite of user sentences.
- FR3. Let Gemini select read tools and explain results. Use existing domain
  services for financial facts, meter checks and draft validation.
- FR4. Retain relevant structured context across 5–10 turns. Recheck scope,
  expiry and source changes before reuse. Never treat chat text as approval.
- FR5. Keep the existing Staging access restrictions and final confirmation.
  Exclude guest access, Production, migrations and new write operations.
- FR6. Evaluate all four modes using the [same cases](evaluation.md).

Approval of this draft would cover the synthetic trial only. Record decisions
in the [review sheet](review.md) before implementation.
