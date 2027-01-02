# Implementation plan

Planning only. Follow the [specification](spec.md) and [test plan](quickstart.md).
All implementation tasks await owner review.

## Findings from static inspection

- In src/assistant/privacy-v2.ts, mention references use a mention source.
  State, analytics and invoice rows use a room-number source. The key in
  reference-registry.ts includes source, purpose, version, value and label.
  Different sources produce different references. This proves a mismatch,
  not the cause of every model response.
- In llm.ts a later list replaces an earlier list. A text pattern can also
  substitute a draft warning for an answer about existing invoices. Test
  these independently. No private conversation trace is needed.
- history.ts persists encrypted registry snapshots, provider exchanges,
  draft state and a last filter. Reference availability and the recent
  message window are separate concerns.

## Design and sequence

1. Reproduce each failure with synthetic fixtures and deterministic model
   responses before changing behavior. Capture assertions in memory only.
2. Resolve all entry points through the same authorized entity identity.
   Use the existing conversation registry with kind and stable internal ID
   under the owner and thread binding. Resolve missing IDs server-side in
   bounded batches. Never key by number alone or send database IDs. Keep
   random tokens, type checks and expiry. Separate identity from mutable
   labels, allowed operations, lease scope, versions and provenance.
   Do not remove source checks globally or change scalar token semantics.
   Contract and person references carry explicit authorized relationships
   to a room where needed. An invoice reference never grants room access.
3. Reconcile legacy aliases on read only when current authorized evidence
   proves identity. Normalize trusted structured fields and provider history
   in memory, never arbitrary user text. Reject ambiguous aliases. Keep
   snapshots backward readable, revision checked and encrypted. Verify
   rollback before persisting any new representation. Avoid schema changes.
4. In tools.ts and llm.ts collect results per turn and requested scope.
   Verify room, lease, period, payment filter, pagination and completeness.
   Deduplicate by invoice identity. Keep independent queries separate.
   Resolve contradictory snapshots by fresh authorized lookup or report
   uncertainty. Build cards and the factual reply from the same result.
   Keep the provider free to interpret requests. Suppress unsupported
   action claims through actual workflow state, not broad phrase matches.
5. In history.ts and workflow.ts retain bounded structured context for
   authorized targets across interruptions, separate from the single draft.
   Recheck current contract, prior meter and applicable rate before preview.
   Use src/domain/billing for usage and VND, including replacements and
   historical prices. Never compute money in the model or UI. Expire stale
   approvals. Keep confirmation, transaction and duplicate protection intact.
6. Run the acceptance matrix locally, then on approved synthetic Staging.
   Use existing infrastructure only. Stop on quota, privacy or correctness
   failures. No deployment, database access or provider calls in planning.

## Constitution and release review

Keep domain dependencies one-way, integer VND, existing Vietnam periods,
encrypted storage, server permissions and explicit failure handling.
No dependency, table or migration planned. If compatibility needs a migration,
stop for review. Review all diffs and run publication checks before any push.
Require green CI, verified Staging revision, owner authorization and a
rollback rehearsal before merge. Revert through a reviewed PR if necessary.
Disable the assistant via existing controls if privacy or write integrity
fails. Never roll back ledger records to revert a UI change.
