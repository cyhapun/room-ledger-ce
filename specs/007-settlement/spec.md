# Feature Specification: Settlement Screen

**Feature Branch**: `feat/007-settlement`
**Created**: 2026-12-28
**Status**: Implemented
**Input**: End a contract, on time or early, and settle deposit, debts and utilities. The rules are in `specs/002-billing-core`.

## User Scenarios & Testing

### User Story 1 - Settle a contract (Priority: P1)

The owner enters the last day, the meter index, money to return and a note, checks the result and confirms.

**Acceptance Scenarios**:

1. **Given** an active contract, **When** the screen opens, **Then** the deposit shows, with fields for the extra refund, other amounts owed and a note.
2. **Given** the fields are filled in, **When** the owner asks for a preview, **Then** it shows deposit + extra refund - owed, and nothing is saved.
3. **Given** a last day before the agreed end, **When** the preview shows, **Then** it says that the contract ends early.
4. **Given** months without a rent invoice, **When** the preview shows, **Then** it names them, says they are not included and links to billing.
5. **Given** the settlement is confirmed, **When** it is saved, **Then** its page opens, where the money returned or received is recorded.
6. **Given** a settlement made by mistake, **When** it is canceled from its page, **Then** the contract is active again.

## Requirements

- **FR-001**: Early and normal endings MUST use the same screen.
- **FR-002**: The app MUST NOT decide about returned rent or a kept deposit. The owner enters the amounts.
