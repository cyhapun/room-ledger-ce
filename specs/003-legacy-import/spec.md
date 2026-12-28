# Feature Specification: Legacy Import

**Feature Branch**: `feat/003-legacy-import`
**Created**: 2026-12-28
**Status**: Implemented
**Input**: Move the data of the legacy app from MongoDB to PostgreSQL. The owner must see the same data afterwards.

## User Scenarios & Testing

### User Story 1 - Check the result before saving (Priority: P1)

The owner runs the import on a backup and reads a report. Nothing is saved.

**Independent Test**: Run it without `--commit` and find an empty database and a report.

**Acceptance Scenarios**:

1. **Given** a backup, **When** the import runs without `--commit`, **Then** the report is written and the database stays empty.
2. **Given** a wrong legacy encryption key, **When** the import runs, **Then** it stops. It never stores an unreadable national ID.
3. **Given** a database that already has rooms, tenants or contracts, **When** the import runs, **Then** it stops, so that new work is never overwritten.

### User Story 2 - See the same data (Priority: P1)

Every room, tenant, contract, reading and invoice shows the same values as in the legacy app.

**Independent Test**: Compare both sides row by row.

**Acceptance Scenarios**:

1. **Given** any legacy invoice, **When** it is imported, **Then** its room, tenant, month, total, paid and remaining amounts match, or the report explains why not.
2. **Given** a difference without an explanation, **When** the import runs with `--commit`, **Then** nothing is saved.
3. **Given** an invoice whose contract was deleted, **When** it is imported, **Then** it is still shown, under a contract rebuilt from the invoice and flagged.
4. **Given** any legacy record, **When** it is imported, **Then** an encrypted verbatim copy is kept, found by collection and `_id`.

### User Story 3 - Find legacy mistakes (Priority: P2)

The report lists what the owner should check, by room and month.

**Acceptance Scenarios**:

1. **Given** two invoices for a contract and month, **When** they are imported, **Then** both are kept and flagged.
2. **Given** a settlement that overwrote a paid rent invoice, **When** it is imported, **Then** the amounts stay as they were and the invoice is flagged.
3. **Given** payments that do not add up to the paid amount on the invoice, **When** they are imported, **Then** no payment is dropped and the invoice is flagged.

## Requirements

- **FR-001**: The import MUST only read a `mongodump` folder. It never connects to the legacy database.
- **FR-002**: It MUST save everything or nothing.
- **FR-003**: National IDs and phone numbers MUST be encrypted with the new key, and MUST NOT appear in the report.
- **FR-004**: Verbatim copies MUST be encrypted, because legacy records can hold national IDs in plain text.
- **FR-005**: Login sessions MUST NOT be imported.
- **FR-006**: An account that still has the default password of the legacy app MUST be imported without a password.
- **FR-007**: The end of a contract MUST come from its termination date, never from `end_date`.

## Success Criteria

- **SC-001**: Every imported record is compared with what the legacy app shows, and no difference is unexplained.

## Assumptions

- Each run fills an empty database. The final migration after the parallel run uses a new database, so nothing has to be merged or deleted.
- An invoice marked paid without any recorded amount gets one payment for its total, so that it stays paid. The report lists it.
- A payment without an invoice cannot be shown. The legacy app deletes payments with their invoice, so none is expected. It is kept as a copy and reported.
- The rent of an active contract is the current price of its room, as in the legacy app. An ended contract keeps the rent last billed.
- Prices for electricity and water are worked out from readings and invoices. See `specs/008-import-readiness`.
- A tenant may move in on the day the previous one leaves.
