# 062 — Consistent assistant references and invoice checks

Status — proposed for owner review. Planning only. No behavior change.

## User stories and acceptance criteria

### P1 — Recognize the same room throughout a conversation

As an authorized user I can select two rooms, change topics, and return to
either room without having to repeat a valid selection or reading.

- R1. Within one authorized conversation, each entity has one opaque typed
  reference across mentions, context, tool calls, results and follow-ups.
  Different rooms, people, contracts and invoices remain distinct. A person
  with two leases requires explicit lease context. Never infer a relationship
  from a matching name, amount, room label or list position.
- R2. Preserve each reading with its room, contract and period. Identify the
  room and period in warnings and clarification questions. When the user
  corrects one reading, invalidate only approvals affected by that correction.
  If the target is uncertain, ask which room before changing the draft.

### P1 — Verify invoices without creating them

- R3. A check for two rooms in one period reports each authorized result
  with payment status and remaining balance. The text and cards agree even
  if results arrive in reverse order or from separate tool calls. A lookup
  never initiates a draft. An existing invoice and a pending draft are
  different facts.
- R4. Only a successful and exhaustive authorized lookup supports a claim
  of absence. Incomplete, filtered, denied, expired and failed lookups
  must not imply absence. Do not reveal records outside the request.
- R5. A request for both usage and electricity cost returns both per room
  from billing results, with units and period. Explicitly identify missing
  inputs. Distinguish an estimate from an issued invoice. Preserve real zeroes.

### P1 — Keep confirmation deliberate

- R6. Keep one actionable draft at a time. Show its room and period on the
  preview. A typed acknowledgement can reopen a valid preview but cannot
  write. Only the existing authenticated confirmation action can save.
  Never announce a successful save based on generated text. Do not discard
  a valid draft when the user asks a read-only question.

### P1 — Keep references private and compatible

- R7. Maintain fixed V1.5 in the live app, current tenant contact protections,
  free-text warning, manual masking and guest isolation. No extra raw data
  goes to the provider. Recheck authorization and freshness for each use.
- R8. Existing encrypted conversations remain readable. Reuse old references
  only with verified identity and scope. Ask for reselection if unresolved.
  No bulk history rewrite. Preserve existing expiration and deletion rules.

## Clarifications for review

Proposed defaults are separate confirmation per room, factual summaries
rendered by the app for invoice checks, and natural model responses for
other conversation. An unspecified follow-up uses an unambiguous active
period, otherwise ask. Use existing billing rules for period selection.

Out of scope are batch writes, automatic approval, changes to accounting
rules, more permissive access, longer retention and new paid services.
