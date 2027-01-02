# Proposed data model

Use one installation per database, matching current deployment isolation.

- Knowledge document holds a stable unique key, kind, lifecycle, active revision reference, edit version and timestamps.
- Knowledge revision holds its parent, monotonically increasing version, encrypted payload, source version, keyed digest, author and UTC creation time. Payload includes title, summary, aliases, terms, body, examples, source references and applicable workflow tags.
- A composite foreign key keeps the active revision attached to its own document. Constrain kinds, unique revisions and allowed lifecycle states. Evaluation cases are permanently excluded from the model-facing query. The existing audit facility records IDs, action and revision only.

## Invariants

Draft edits append revisions. Publication atomically checks the expected edit version, advances the active pointer and records the audit event. Disabling or archiving removes active eligibility immediately. Restore records a new publication of a prior revision. Recheck enabled revisions before each tool read and invalidate affected pending drafts before confirmation. Keep old chat text as historical conversation only.

## Import contract

Validate input version, unique keys, known references, field limits and allowed kinds before opening a write transaction. Report totals and IDs only. Identical key and source version with identical digest is a no-op. Divergent content or newer local edits require manual resolution. Preserve original source and approved edits as distinct revisions. Reject partial or wrong-target batches. A full library activation switches all selected pointers together.

## Retrieval contract

Start with a small bounded in-memory ranking over eligible decrypted metadata on the server. Proposed limits for testing are 12 summaries per shortlist, 3 selected documents and 4,000 characters of excerpts per tool result. Split at complete rule boundaries and report truncation. Ask for a narrower topic if a complete required rule cannot fit. Never send full documents to ordinary clients. Use a generic activity label and authorized result summaries. Only the administration view may read full originals. Model responses may paraphrase approved content.
