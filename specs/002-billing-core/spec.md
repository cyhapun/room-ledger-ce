# Feature Specification: Billing Core

**Feature Branch**: `feat/002-billing-core`
**Created**: 2026-12-28
**Status**: In progress
**Input**: The data model for rooms, tenants, contracts, readings, invoices and payments, and the only code that calculates money. No screens.

## User Scenarios & Testing

### User Story 1 - Issue monthly invoices correctly (Priority: P1)

The owner bills a room for a month from the agreed rent, the meter reading and the current prices.

**Why this priority**: The legacy app duplicated invoices and used the wrong electricity price.

**Independent Test**: Issue an invoice for a contract and compare every line.

**Acceptance Scenarios**:

1. **Given** rent 2,000,000, 100 kWh at 3,500 and water 50,000, **When** the invoice is issued, **Then** the total is 2,400,000.
2. **Given** an invoice for a month, **When** it is issued again, **Then** the request is refused and nothing changes.
3. **Given** a rent-only invoice issued at move-in, **When** the month's reading is entered, **Then** electricity and water are added to that same invoice.
4. **Given** a previous index of 1000, **When** 100 is entered, **Then** it is refused.
5. **Given** a price change next month, **When** this month is billed, **Then** the current price applies.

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

The owner ends a contract, bills the remaining utilities and applies the deposit.

**Why this priority**: The legacy app overwrote a paid rent invoice.

**Independent Test**: Settle a contract whose current month is paid and compare both invoices.

**Acceptance Scenarios**:

1. **Given** a paid invoice this month, **When** the contract ends, **Then** that invoice is unchanged and a separate settlement invoice exists.
2. **Given** a deposit of 1,000,000 and charges of 400,000, **When** 400,000 of it is applied, **Then** nothing is due and 600,000 is to be refunded.
3. **Given** an ended contract, **When** it is settled again, **Then** the request is refused.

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
- **FR-007**: Every write MUST add an audit entry in the same transaction.

### Key Entities


## Success Criteria

- **SC-001**: Tests reproduce legacy defects 1 to 5 and 7 and show the new behavior.
- **SC-002**: Simultaneous writes are tested against a real PostgreSQL server in CI.

## Assumptions


- The first month is charged in full. The rent invoice may be issued at move-in, before the first reading.
- Settlement does not charge rent. It charges water only if water was not billed that month.
- Overpayment is refused. The deposit cannot be applied beyond the settlement charges.
- Prices for a month are those in effect on its first day. A room price takes precedence over the general one.
