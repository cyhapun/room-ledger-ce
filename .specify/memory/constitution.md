# Rental Management v2 Constitution

## Core Principles

### I. Money is calculated in one place

Amounts MUST be integers in VND. Every calculation MUST live in `src/domain/billing` as pure functions that do not touch the database. The UI, printed invoices and the chatbot MUST NOT recalculate totals.

*Why: the legacy app computed totals in four places with different rules.*

### II. The database rejects bad data

A rule that can be expressed as a foreign key, `UNIQUE`, `CHECK` or transaction MUST be enforced by the database. Derived values such as "amount due" or "room is occupied" MUST NOT be stored.

*Why: the legacy app produced duplicate invoices, orphaned records and lost payments.*

### III. No data is lost

Invoices, payments, meter readings and contracts MUST NOT be hard deleted. Mistakes are corrected by voiding or reversing. Every legacy document MUST be kept verbatim and be traceable from its new record. Migration scripts MUST only read from the legacy database.

### IV. Test first for money


### V. AI proposes, people confirm

The chatbot MUST NOT write data directly, run SQL or delete anything. It creates a draft, the user confirms it, and the same services and permissions as the UI apply.

### VI. Tenant data is protected

National ID and phone numbers MUST be encrypted at rest and masked by default. They MUST NOT appear in logs, git, test data or AI requests; phone numbers may be sent to the AI only when masked. Every write MUST check permissions on the server.

### VII. Failures are visible

Empty `catch` blocks are forbidden. A failed operation MUST be reported to the user as failed.

### VIII. Simplicity first

Add a library, table or abstraction only when the feature being built needs it.

## Technical Constraints

- The stack is defined in `docs/TECH_STACK.md`. A stack change updates that file in the same pull request.
- `src/app` and `src/assistant` may call `src/domain`. `src/domain` never calls them.
- Timestamps are stored in UTC and shown in Vietnam time. Billing periods use `YYYY-MM`.
- Code and documentation are in English. Text shown to users is in Vietnamese.

## Workflow

1. Each feature follows specify, clarify, plan, tasks, analyze, implement, converge.
2. Branches, commits and merges follow `CONTRIBUTING.md`.
3. When a business rule is unknown, record the default chosen as an assumption in the spec and tell the project owner. Do not hide a guess in code.

## Governance

This constitution takes precedence over other project habits. The project owner may amend it at any time. Bump MAJOR when removing or redefining a principle, MINOR when adding one and PATCH when clarifying wording.

**Version**: 0.2.0 | **Status**: in effect as a working draft, not yet reviewed line by line by the project owner | **Last Amended**: 2026-12-28
