# Feature Specification: Invoices and Payments

**Feature Branch**: `feat/006-invoices`
**Created**: 2026-12-28
**Status**: In progress
**Input**: Screens to bill one room at a time, send the invoice and record what was paid.

## User Scenarios & Testing

### User Story 1 - Bill a room (Priority: P1)

The owner sees which rooms still need an invoice this month, enters the new meter index of one, checks the amounts and issues the invoice.

**Acceptance Scenarios**:

1. **Given** a contract without an invoice for this month, **When** the invoice page opens, **Then** the room is listed with its due day.
2. **Given** a new index, **When** the owner asks for a preview, **Then** the lines, the usage and the total show and nothing is saved.
3. **Given** a preview, **When** the index is changed, **Then** the preview disappears and must be asked for again.
4. **Given** the first month of a contract, **When** it is billed, **Then** no index is asked for.
5. **Given** a meter that was replaced, **When** both indexes are entered, **Then** the usage of both meters is billed.
6. **Given** other unpaid invoices, **When** an invoice shows, **Then** their total is mentioned and not added.

### User Story 2 - Send the invoice (Priority: P1)

**Acceptance Scenarios**:

1. **Given** an invoice, **When** the owner opens it for the tenant, **Then** an image shows that can be saved, shared or printed.
2. **Given** an amount due and a bank account in the settings, **When** the image is made, **Then** it holds a transfer QR code with the amount and a description.
3. **Given** no bank account in the settings, **When** the image is made, **Then** it has no QR code.

### User Story 3 - Record payments (Priority: P1)

**Acceptance Scenarios**:

1. **Given** an amount due, **When** a payment is recorded, **Then** the rest due and the status change.
2. **Given** a form sent twice, **When** it arrives, **Then** one payment is recorded.
3. **Given** a payment entered by mistake, **When** it is reversed with a reason, **Then** both records remain.
4. **Given** an invoice issued by mistake and without payments, **When** it is canceled with a reason, **Then** it can be issued again.

## Requirements

- **FR-001**: The screens MUST show amounts from `src/domain/billing` and never calculate them.
- **FR-002**: Making a QR code MUST NOT send data to another service.
- **FR-003**: Bank details MUST come from the settings of the server, not from the code.
- **FR-004**: The invoice image MUST need a session.

## Assumptions

- Invoices are sent as in the legacy app: an image with a QR code, or on paper.
- The QR code asks for what is left of that invoice, not for older debts.
