# Feature Specification: Dashboard and electricity history

**Feature Branch**: `feat/012-dashboard`
**Created**: 2026-12-28
**Status**: Done
**Input**: The two legacy screens that were still missing, in the legacy style.

## User Scenarios & Testing

### User Story 1 - See how the house is doing (Priority: P1)

**Acceptance Scenarios**:

1. **Given** the owner signs in, **When** the first page opens, **Then** it shows rooms, debts, money received this month, current prices and charts.
2. **Given** a chart, **When** a time range is chosen, **Then** only that chart changes. Months without data are shown as zero.
3. **Given** any chart, **When** the pointer or the keyboard is on a mark, **Then** its values are shown. The same numbers are in a table below it.

### User Story 2 - See which rooms are due (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a rented room without an invoice this month, **When** its due day has passed, **Then** it is shown as overdue, with a button to bill it.
2. **Given** a day in the chart, **When** it is clicked, **Then** the rooms due on that day are listed.

### User Story 3 - Look up meter readings (Priority: P2)

**Acceptance Scenarios**:

1. **Given** past invoices, **When** the electricity history is opened, **Then** it lists the old index, new index and use of each room, for this month, this year or all time.

## Requirements

- **FR-001**: Every figure MUST be calculated in `src/domain`. Pages only show it.
- **FR-002**: Void invoices and readings MUST NOT be counted.
- **FR-003**: Readings marked for review MUST be left out of the electricity chart, and the page MUST say how many.
- **FR-004**: A debt moved to a settlement MUST NOT be counted as income twice.

## Assumptions

- Income is counted on the day the money was received, not in the month of the invoice.
- A deposit is not income while the contract runs. At the settlement, the part that covers what the tenant owes becomes income, and returning the rest is not a loss.
- "Soon" means within three days, as in the legacy app.
- Electricity is shown in the month it was billed, which is one month after it was used.
