# Feature Specification: Correct an Invoice

**Feature Branch**: `feat/019-correct-invoice`
**Created**: 2026-12-28
**Status**: Done
**Input**: "A button to correct an invoice. Today a paid invoice has to be un-paid, voided and issued again."

## User Scenarios & Testing

### User Story 1 - Fix a wrong meter index or rent (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a paid invoice with a misread index, **When** the right index is saved, **Then** a new invoice takes its place with the same payments on the same days, and the old one is in "Đã hủy".
2. **Given** the new total is higher or lower than what was paid, **When** it is saved, **Then** the rest shows as owed by the tenant or to be given back.
3. **Given** the form, **When** a value is typed, **Then** the old total, new total and the rest to pay are shown before saving.
4. **Given** a later month was measured from this index, **When** another index is saved, **Then** it is refused and that month is named.

## Requirements

- **FR-001**: The old invoice, its reading and its payments MUST be kept, voided or reversed.
- **FR-002**: Everything MUST be saved together or not at all, and sending the form twice MUST correct once.
- **FR-003**: Income per day MUST only change when the owner records money.
- **FR-004**: Prices and lines that are not corrected MUST stay as they were, even when the contract rent or the electricity price has changed since.
- **FR-005**: Settlements, and invoices of ended contracts, are refused.

## Assumptions

- The rent entered here applies to this invoice only. The contract keeps its rent.
- A replaced meter that was forgotten is rare. It still needs the invoice to be voided and issued again.
