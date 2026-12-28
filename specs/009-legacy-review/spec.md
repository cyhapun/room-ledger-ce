# Feature Specification: Legacy Review

**Feature Branch**: `feat/009-legacy-review`
**Created**: 2026-12-28
**Status**: Done
**Input**: The owner checks, in the app, the mistakes the import found in the legacy data.

## User Scenarios & Testing

### User Story 1 - See what to check (Priority: P1)

**Acceptance Scenarios**:

1. **Given** imported data with issues, **When** the owner opens "Dữ liệu cũ", **Then** issues are grouped by kind, with room, month and a link to the record.
2. **Given** no issue left to check, **When** the menu is shown, **Then** it has no such item.

### User Story 2 - Check them off (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a record whose issues are all checked, **When** the last one is checked, **Then** the record loses its "Cần kiểm tra" label.
2. **Given** two invoices for one contract and month, **When** the owner checks off the second, **Then** the app asks to void one of them first.
3. **Given** an account that can only view, **When** it opens the screen, **Then** it can read the issues but not check them off.

## Requirements

- **FR-001**: Checking an issue off MUST be written to the audit log.
- **FR-002**: It MUST NOT change any amount, date or index.
- **FR-003**: A record that still breaks a rule MUST keep its label.

## Assumptions

- An issue cannot be unchecked. It stays in the list of checked ones.
