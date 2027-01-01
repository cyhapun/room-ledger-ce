# Feature Specification: Billing Core

**Feature Branch**: `feat/002-billing-core`
**Created**: 2026-12-28
**Status**: Implemented
**Input**: The data model for rooms, tenants, contracts, readings, invoices and payments, and the only code that calculates money. No screens.

## User Scenarios & Testing

### User Story 1 - Issue monthly invoices correctly (Priority: P1)

The owner bills a room for a month from the agreed rent, the meter reading and the current prices.

**Why this priority**: The legacy app duplicated invoices and used the wrong electricity price.

**Independent Test**: Issue an invoice for a contract and compare every line.

**Acceptance Scenarios**:

1. **Given** rent 2,000,000, 100 kWh used last month at 3,500 and water 50,000, **When** the invoice is issued, **Then** the total is 2,400,000.
2. **Given** an invoice for a month, **When** it is issued again, **Then** the request is refused and nothing changes.
3. **Given** a tenant who moved in on May 20, **When** May and June are invoiced, **Then** May holds one full month of rent and nothing else, and June holds the rent for June and the utilities for May.
4. **Given** a previous index of 1000, **When** 100 is entered, **Then** it is refused.
5. **Given** a price change on June 1, **When** the utilities for May are billed in June, **Then** the May price applies.
6. **Given** an invoice for May that was never issued, **When** July is invoiced before June, **Then** it is refused, so no month is skipped unnoticed.

### User Story 2 - Record payments (Priority: P1)

The owner records full or partial payments and corrects mistakes.

**Why this priority**: The legacy app lost a payment when two were recorded together.

**Independent Test**: Record payments and compare the amount due.

**Acceptance Scenarios**:

1. **Given** 2,400,000 due, **When** 1,000,000 is paid, **Then** 1,400,000 is due and the invoice is partially paid.
2. **Given** two payments sent at the same time, **When** both succeed, **Then** both count.
3. **Given** a request sent twice, **When** it carries the same key, **Then** one payment exists.
4. **Given** a payment entered by mistake, **When** it is reversed, **Then** both records remain and the amount due returns to its earlier value.
5. **Given** 400 due, **When** 500 is entered, **Then** it is refused.

### User Story 3 - Settle a contract (Priority: P1)

The owner ends a contract. The settlement shows the deposit, an extra refund, what the tenant owes and a note:

`refund to tenant = deposit + extra refund - amount owed`

**Why this priority**: The legacy app overwrote a paid rent invoice.

**Independent Test**: Settle a contract whose current month is paid and compare both invoices.

**Acceptance Scenarios**:

1. **Given** a paid invoice this month, **When** the contract ends, **Then** that invoice is unchanged and a separate settlement invoice exists.
2. **Given** a deposit of 1,000,000, an extra refund of 200,000 and 400,000 owed, **When** the contract is settled, **Then** 800,000 is to be refunded.
3. **Given** a deposit of 1,000,000 and 1,300,000 owed, **When** the contract is settled, **Then** the tenant has 300,000 left to pay.
4. **Given** an unpaid invoice, **When** the contract is settled, **Then** the debt moves to the settlement, the old invoice is closed, and the debt is counted once.
5. **Given** an agreed end date in the future, **When** the settlement is previewed, **Then** it says the contract ends early.
6. **Given** an ended contract, **When** it is settled again, **Then** the request is refused.
7. **Given** a settlement made by mistake with no money paid or refunded, **When** it is voided, **Then** the contract is active again and the old debts are open again.

### Edge Cases

- A tenant moves out and another moves in during one month: each contract has its own readings.
- A meter is replaced: usage on the old meter is entered separately.
- No price is configured: invoicing is refused with a clear reason.
- Imported records that break a rule are kept and flagged for review. They are exempt from uniqueness until resolved.

## Requirements

- **FR-001**: One non-void invoice per contract, month and kind MUST exist at most.
- **FR-002**: An invoice total MUST equal the sum of its lines, and each line MUST equal quantity times unit price.
- **FR-003**: Paid and due amounts MUST be calculated from payments and never stored.
- **FR-004**: Two contracts for one room MUST NOT overlap.
- **FR-005**: Invoices and payments MUST be corrected by voiding or reversing, never by deleting.
- **FR-006**: An invoice with payments MUST NOT be voided until they are reversed.
- **FR-007**: Money refunded to a tenant MUST be recorded, like a payment.
- **FR-008**: Every write MUST add an audit entry in the same transaction.

### Key Entities

A contract links a tenant to a room. Invoices group line items, and payments record collections.

## Success Criteria

- **SC-001**: Tests reproduce legacy defects 1 to 5 and 7 and show the new behavior.
- **SC-002**: Simultaneous writes are tested against a real PostgreSQL server in CI.

## Assumptions

- The amount owed at settlement includes unpaid invoices. Invoices flagged for review are left out and reported.
- A tenant who leaves up to the monthly due day has not started another month. The owner can change the number of months of water charged.
- The settlement reports months without a rent invoice; it does not charge them by itself.
- Overpayment is refused.
- Utility prices are those in effect on the first day of the month they were used in. A room price takes precedence over the general one.
