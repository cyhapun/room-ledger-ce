# Feature Specification: Legacy Review

**Feature Branch**: `feat/009-legacy-review`
**Created**: 2026-12-28
**Status**: Done. The screen was replaced by a command on 2026-12-28
**Input**: The owner checks the mistakes the import found in the legacy data. Later the owner had the screen removed, because it is not a feature for running a rental house.

## User Scenarios & Testing

### User Story 1 - See what to check (Priority: P1)

**Acceptance Scenarios**:

1. **Given** imported data with issues, **When** `npm run check-legacy` runs, **Then** it lists each issue with its kind, room and month.
2. **Given** the app, **When** it is used, **Then** no screen or menu item is about the import.

### User Story 2 - Check them off (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a record whose issues are all checked, **When** the last one is checked, **Then** the record loses its "Cần kiểm tra" label.
2. **Given** two invoices for one contract and month, **When** the owner checks off the second, **Then** the app asks to void one of them first.

## Requirements

- **FR-001**: Checking an issue off MUST be written to the audit log.
- **FR-002**: It MUST NOT change any amount, date or index.
- **FR-003**: A record that still breaks a rule MUST keep its label.

## Assumptions

- An issue cannot be unchecked. It stays in the list of checked ones.
