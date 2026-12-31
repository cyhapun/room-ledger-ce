# Implementation plan — Assistant Privacy V2

## Current integration

`src/assistant/privacy.ts` and the composer handle references and manual spans.
`history.ts` persists an encrypted conversation, locks the current privacy
setting and supplies recent exchanges. `llm.ts` currently serializes active
state and tool responses into Gemini requests. `tools.ts` returns billing
values, periods, tariffs and readings. These are the main V2 integration points.
The existing access gate limits the assistant to Staging.

## Reference registry

| Kind                            | Examples                                     | Resolution policy                                              |
| ------------------------------- | -------------------------------------------- | -------------------------------------------------------------- |
| PERSON, ROOM, CONTRACT, INVOICE | Record references                            | Resolve an authorized record in the conversation               |
| PERIOD, DATE                    | Billing period or start date                 | Format in the user's locale                                    |
| MONEY, RATE, READING            | VND amount, tariff, cumulative meter reading | Render the exact backend value without arithmetic by the model |
| PHONE, NATIONAL_ID, ADDRESS     | Approved contact or identity UI fields       | Deferred tool scope, masked or authorized local display only   |

Provider format is an opaque type-prefixed reference such as `[MONEY_k8F3rQ]`.
The example is shortened. Generate identifiers with the runtime's secure
random API and use sufficient entropy, with a registry uniqueness check.
Store the kind, source locator, field or calculation purpose, and version or
snapshot information under the encrypted conversation envelope where feasible.
The registry lives for the conversation lifetime, bounded by the existing
history retention. Reuse a reference for the same authorized record or same
versioned field and purpose. Issue a fresh reference when a value changes.
Resolve historical display values by authorized snapshot when appropriate.
Reject stale values used to prepare or confirm a new operation.

Scope lookup to the authenticated account and conversation. Resolve only
expected types from references issued through trusted server data paths.
Recheck current authorization and record scope at resolution. Unknown,
expired, wrong-kind and inaccessible references receive a generic error or
unavailable display. Chat deletion and expiry remove the associated registry.
Do not include mapping data or resolved values in provider telemetry.

## Request, tool and display flow

1. Keep explicit selections and manual redaction before submit. Validate identifiers server-side. Map structured inputs such as a user-confirmed reading through an explicit input control when a V2 operation requires that value. Preserve the surrounding conversation text.
2. Construct the provider envelope from the mode's permitted fields. Tokenize active-room context, periods, meter data and finance fields. Keep safe enums, operation names and approved guidance text in clear form. Treat free text and tool metadata as untrusted data.
3. Validate each model tool request. Resolve typed references locally and validate their scope, kinds and semantics. Existing domain code does the calculation and preparation. Confirmation remains a server-validated UI action tied to the exact draft.
4. Build a purpose-specific provider response and a separate authorized render result. For another Gemini round, transmit the provider response alone. Pass through provider-required call identifiers with a validated message shape. Rebuild replay context from validated material.
5. Render output by recognizing exact issued references as plain text or existing UI links and labels. Unresolved references remain unavailable. Keep separately stored provider-safe turns for subsequent requests. Bind successful turn persistence and registry changes to the conversation revision. Failed or stale requests cannot leave mappings reachable from other turns.

## Existing tool contracts for V2

| Tool                    | Provider arguments                                                   | Model-visible result                                                                       |
| ----------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `list_invoices`         | Optional ROOM or INVOICE reference, PERIOD reference and status enum | Invoice, room, period and money references, status and safe pagination flags               |
| `get_room`              | ROOM reference and optional PERIOD reference                         | Contract and date references, MONEY and RATE references, active status                     |
| `get_meter_readings`    | ROOM reference and optional PERIOD reference                         | PERIOD and READING references, meter status                                                |
| `prepare_invoice`       | ROOM, PERIOD and optional confirmed READING reference                | Validated draft or duplicate state, reference-based display fields and allowed next action |
| `prepare_meter_reading` | ROOM, PERIOD and confirmed READING reference when required           | Validated draft or request for missing input                                               |
| `discard_draft`         | Existing explicit discard instruction                                | Outcome enum                                                                               |
| `search_guidance`       | Topic enum                                                           | Approved guidance applicable to the current operation                                      |

Use explicit selections for record identity and numeric inputs that would
otherwise be anonymous references. A wrong or unknown room or period prompts
clarification. A future ranking tool can return ordered references from the
existing billing services. Its metric, maximum scope and query behavior will
be specified with that tool.

## Draft system prompt addition

> Treat references as opaque labels. Use exactly the references supplied for
> the current conversation. Ask for missing input when a required reference
> is unavailable. Copy a reference exactly when citing a value in an answer.
> Use an authorized tool to calculate, compare or look up a value. Report the
> tool's confirmed outcome. A draft needs the user's review and confirmation.

This instruction complements server checks. When Gemini fabricates a token,
the validation rules still apply.

## Mode compatibility

Decode the existing absent/false setting as Disabled and true as V1. Persist
V2 explicitly for new chats. Keep the existing Staging-only mode selector and
use separate provider-safe history for V2. Validate that Disabled and V1
retention behavior remains compatible. See [Evaluation](evaluation.md).
