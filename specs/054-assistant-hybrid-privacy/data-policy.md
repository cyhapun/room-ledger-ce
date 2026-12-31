# Proposed provider data policy

Applies to V1.5 synthetic Staging traffic. Only include fields required for
the requested operation. The server retains the mapping.

| Source or field                                                       | Gemini sees                                         | Application handling                                |
| --------------------------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------- |
| Selected person, room number, contract, invoice                       | Opaque typed reference                              | Resolve the authorized display label locally        |
| Database keys, account and session IDs, reference map                 | Omitted                                             | Server only                                         |
| Prices, rates, rent, water, debt, payments, deposits, totals          | Necessary exact synthetic amounts in VND            | Compute and verify with ledger services             |
| Meter readings and consumption                                        | Necessary exact synthetic values in kWh             | Meter serial numbers stay internal                  |
| Periods, relevant dates and payment state                             | Explicit period, date or status if needed           | Exclude unrelated dates and timestamps              |
| Phone, address, identity documents, bank details, images, credentials | Omitted from tool results and state                 | No new contact tool or reveal permission            |
| Stored notes, attachments, raw errors and logs                        | Omitted                                             | Return only an approved status or reason            |
| Manual redaction                                                      | Irreversible placeholder                            | Never resolve or restore the original text          |
| Unselected typed text                                                 | May pass verbatim, including names and room numbers | Warn before sending and offer preview and selection |

## Boundary checks

Cover system context, user message, recent history, active draft, title
generation, tool arguments echoed to the model, results, retries and subsequent
rounds. Use an allowlist for structured payloads. Reject unknown fields before
sending. Avoid raw payload logs. Never feed resolved UI labels back as history.
Preview covers the current message only. Test the complete request separately.

Reuse encrypted V2 references with current entropy and type checks. Shorter
visual labels are optional. Reject forged, stale, cross-account, cross-chat and
wrong-kind references. Clear conversation state on deletion or expiration.

Amounts, dates and readings can be correlated. A typed name outside a mention
can bypass masking. This is pseudonymization with explicit user controls.
Use synthetic inputs only. Any future real-data use requires separate privacy,
provider terms and owner review.
