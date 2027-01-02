# Synthetic acceptance matrix

Status — planned, no test run claimed. Use isolated fixtures, a fake clock
and a stub provider first. Use only fabricated data on approved Staging.
Keep only aggregate pass counts and failure categories. Never export chat
transcripts, identifiers, private endpoints, secrets or provider payloads.

## Reproduction

Use independent resets for draft and posted invoice scenarios. Use two
fictional rooms A and B, one billing period and distinct leases. For drafts
set A to 100 → 160 and B to 200 → 220 at a synthetic rate of 2,000 VND/kWh.
For posted invoices set A to paid and B to a remaining 80,000 VND.

| ID  | Exercise                                                                   | Required result                                                                      |
| --- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| C01 | Mention A twice, read state, list invoices, request analytics              | Same room token everywhere, B has another token                                      |
| C02 | Reload, retry, resume after five exchanges, then exceed the context window | Stable authorized identity, focused clarification if context expired                 |
| C03 | Start a new thread or account, replay a token or change its kind           | No cross-scope reuse, disclosure or action                                           |
| C04 | Same name, multiple leases, reassigned room number, archived room          | No identity merge or transfer of authority                                           |
| C05 | Restore old mixed aliases, ambiguous aliases and a stale revision          | Verified aliases converge, ambiguity prompts reselection, stale write rejected       |
| C06 | Check both posted invoices in reverse order and in separate calls          | Two matching cards, A paid, B owes 80,000 VND, no draft message                      |
| C07 | Repeat a tool result, then change period or payment filter                 | No double counting or carryover to an unrelated scope                                |
| C08 | One absent bill, partial page, filtered result, timeout, denial            | Report absence only for a complete matching search, preserve verified results safely |
| C09 | Model contradicts cards or uses completion language during lookup          | Verified facts remain visible, no fabricated draft or completion                     |
| C10 | Supply both readings, ask a side question, correct B, return to A          | Correct room on each warning, no transfer of readings or approvals                   |
| C11 | Ask for usage and cost before correction                                   | A 60 kWh and 120,000 VND, B 20 kWh and 40,000 VND                                    |
| C12 | Equal readings, missing price, replaced meter, year boundary               | Preserve zero, explain missing input, agree with billing fixtures                    |
| C13 | Type approval with no draft, expired draft and valid preview               | No writes, actionable button only on valid preview                                   |
| C14 | Check existing bills while a draft is pending, double-click confirm        | Lookup preserves draft, only the selected room saved once                            |
| C15 | Inspect provider requests including history, retries and titles            | No resolved private labels, raw IDs or masked spans, unchanged free-text policy      |
| C16 | Guest, unauthorized account, revoked access, fixed live mode in isolation  | No access expansion, guest changes isolated, V1.5 enforced                           |
| C17 | Mobile and desktop, refresh and reopen after prior-version rollback        | Cards, labels and buttons agree, history readable, no unintended write               |
| C18 | Compare all supported privacy modes on the same synthetic lookup           | Same authorized invoice facts, each mode retains its disclosure policy               |

## Exit criteria

All applicable deterministic cases must pass. Run the repository check suite
and review the full diff. With approval, repeat C06, C09, C10–C14 on Staging
using a test editor at phone and desktop widths. Use the free provider only
when quota permits. Verify outcomes via the synthetic ledger independently
of model text. Check guest isolation separately. Report skipped and blocked
cases explicitly. Any mismatch, data exposure or unexpected write blocks merge.
