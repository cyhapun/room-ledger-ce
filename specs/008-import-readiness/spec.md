# Feature Specification: Import Readiness

**Feature Branch**: `feat/008-legacy-readiness`
**Created**: 2026-12-28
**Status**: Done
**Input**: The data must be moved exactly, completely and in the right format before anything else is built.

## User Scenarios & Testing

### User Story 1 - Back up without extra tools (Priority: P1)

The owner copies the legacy database with one command.

**Acceptance Scenarios**:

1. **Given** the address of the legacy database, **When** the backup runs, **Then** every collection except sessions is written, with the exact type of every value.
2. **Given** a connection that breaks halfway, **When** the backup runs, **Then** no folder looks like a full backup.
3. **Given** any error, **When** it is shown, **Then** the address and its password are not.

### User Story 2 - Trust the result (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a field or collection the import does not know, or a number or date in another format, **When** the import runs, **Then** the report names it without showing its value.
2. **Given** an amount the import cannot read, **When** it runs with `--commit`, **Then** nothing is saved. It never becomes zero unnoticed.
3. **Given** a contract, **When** it is imported, **Then** its agreed end, its term and whether it is active match the legacy app.

### User Story 3 - Bill the next month at once (Priority: P1)

**Acceptance Scenarios**:

1. **Given** old readings and invoices, **When** they are imported, **Then** the prices of electricity and water are in the price list, from the month each applied.
2. **Given** a room whose last reading used an unusual price, **When** it is imported, **Then** the room gets its own price and the report says so.

### User Story 4 - Keep the list of mistakes (Priority: P2)

**Acceptance Scenarios**:

1. **Given** a saved import, **When** it finishes, **Then** every issue of the report is in the database.

## Requirements

- **FR-001**: The backup MUST only send read commands, and its files MUST be readable by the current user only.
- **FR-002**: The import itself MUST still only read a folder.
- **FR-003**: Issues and findings MUST NOT hold national IDs, phone numbers or names.
- **FR-004**: Voiding one of two imported invoices that share a reading MUST keep the reading.

## Assumptions

- The price of the house in a month is the most common one on its readings, and the water fee the most common one on its monthly invoices. The owner checks them in the price list.
- A contract without an end, in a room with a newer contract, ended when the newer one started. The legacy app shows such a contract as ended but never stored the date. The report lists each one.
- Whether a room is empty follows from its contracts. A stored status that disagrees is reported.
