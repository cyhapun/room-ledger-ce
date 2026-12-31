# Feature Specification — Assistant Privacy V2

**Status** — Phase 1 design approved by the owner. Setup only. Implementation is on hold until the owner requests it.

**Baseline** — [Spec 052](../052-assistant-privacy/spec.md)

**Trial environment** — Staging with synthetic data and the existing Gemini integration

## User scenarios

### P1 — Read and explain ledger information

An editor asks for invoice details or refers to a room from an earlier turn.
Gemini receives typed references for scoped values and can quote them in its
answer. The server renders authorized values in Room Ledger. A valid reference
survives a follow-up in the same conversation while the source remains accessible.

**Acceptance**

Given an invoice for a synthetic room, the provider request contains room,
invoice, period and money references. The UI displays the original room, period
and amount. Cross-conversation and expired references remain unresolved.

### P1 — Compare values and prepare changes

An editor asks which invoice has the highest outstanding balance, or enters a
reading and asks for a draft. Billing services calculate the result and provide
the order or outcome. The editor can review the values and confirm an exact draft.

**Acceptance**

A ranking contains server-computed positions and displayable amount references.
A reading draft uses the editor's actual input. The existing workflow checks
duplicate periods, changed records and explicit confirmation before writing.

### P2 — Compare protection modes on Staging

A Staging editor can create isolated conversations in Disabled, V1 and V2.
The selected mode is fixed at creation. Each evaluation uses fresh chats and
the same synthetic inputs and records across modes.

**Acceptance**

Old chats keep their existing modes. V2 receives only V2 provider-safe history.
The switch is available only within the existing Staging access boundary.

## Requirements

- **FR-01** Apply a strict, field-level outbound contract to the current message after explicit selection, conversation history, active task state, tool responses and provider replay. Unexpected fields cause a safe failure.
- **FR-02** Use opaque, typed references for required record identifiers and business values. Keep the encrypted mapping scoped to the account and conversation.
- **FR-03** Provide only fields relevant to the current question. Contact and identity values are eligible only through an explicitly approved tool and display policy. Full identity documents, images, credentials and payment secrets have no provider-facing representation.
- **FR-04** Resolve output references from the server registry and recheck current permissions. Render masked display values and use existing authorized reveal controls for any eligible sensitive field.
- **FR-05** Use server-calculated totals, order and comparison results. Gemini can choose a tool or phrase its result. Existing billing and confirmation rules apply.
- **FR-06** Label the preview as a preview of the current message. Test complete outbound requests separately, including follow-up tool rounds.
- **FR-07** Keep the existing Staging guard. Any future production activation requires a separate decision about the provider terms, the data allowed to leave the app and the handling of free text.

## Approved clarifications

- **Tokenize relevant values** means a type label and opaque ID for every sensitive value a tool needs to expose. Permission and relevance determine which fields enter an envelope.
- **Free text on Staging** keeps V1's explicit mention and manual redaction workflow. With synthetic data, unmarked text can still reach Gemini verbatim. Successful V2 tool tokenization alone gives no coverage for personal data typed into free text.
- **Manual redactions** stay irreversible in the conversation transcript. A manually hidden span is separate from a reference to an authorized database field.
- **Initial tool scope** covers existing invoice, room, meter and guidance tools. Tenant contact or identity display has a documented policy and awaits its own feature scope.

## Success criteria

- Supported sensitive values stay out of every provider request in the checked fixture corpus, including retries and subsequent turns.
- The three Staging modes run the same evaluation protocol. Failures and skipped cases are visible in the report.
- The server preserves exact values in authorized rendering and existing confirmation requirements in every deterministic billing case.
