# Feature Specification: Contract Renewal and New Tenants in the Contract Form

**Feature Branch**: `feat/018-contract-renewal`
**Created**: 2026-12-28
**Status**: Done
**Input**: "Add a new tenant while creating the contract, fill in configurable deposit and term defaults, and add a button to renew."

## User Scenarios & Testing

### User Story 1 - Rent a room to someone new (Priority: P1)

**Acceptance Scenarios**:

1. **Given** the contract form, **When** "Khách mới" is pressed, **Then** a name, phone number and national ID can be typed there, and nothing already filled in is lost.
2. **Given** a new tenant and a contract that is refused, **When** it is sent, **Then** neither is saved.
3. **Given** a new contract, **When** the form opens, **Then** the deposit and end date use the configured defaults. It follows the start date and both can be changed.

### User Story 2 - Renew a contract (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a contract past its agreed end, **When** "Gia hạn" is pressed, **Then** the next end in steps of the configured term after today is suggested, and one tap saves it.
2. **Given** a tenant without an agreed end, **When** "Không hẹn ngày" is pressed, **Then** the contract has no end and is no longer shown as overdue.
3. **Given** a contract that has ended, **When** it is renewed, **Then** it is refused.

## Requirements

- **FR-001**: Renewing MUST only change the agreed end. The rent, deposit and invoices stay as they are.
- **FR-002**: The old and new end MUST be in the audit log.

## Assumptions

- A new rent on renewal is set with "Sửa", because the owner changes rents per contract.
