# Feature Specification: Faster Monthly Billing

**Feature Branch**: `feat/016-faster-billing`
**Created**: 2026-12-28
**Status**: Done
**Input**: "Show the total while the index is typed, a button for the next room, a button to collect everything from the list, and a warning when the usage is unusually high."

## User Scenarios & Testing

### User Story 1 - Bill room after room (Priority: P1)

**Acceptance Scenarios**:

1. **Given** the billing form, **When** the new index is typed, **Then** the lines and the total appear at once and the invoice can be saved without another step.
2. **Given** an index below the previous one, **When** it is typed, **Then** no total is shown, and saving is refused with the reason.
3. **Given** an invoice issued today, **When** it or its picture is open and other rooms still need one, **Then** a button leads to the next room in order of due date.

### User Story 2 - Notice a wrong index (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a room that normally uses 40 kWh, **When** the index gives 200 kWh, **Then** a warning compares both, and saving needs a tick that the index was checked.
2. **Given** a contract with fewer than two readings, **When** it is billed, **Then** there is no warning: nothing is known about its normal use.

### User Story 3 - Collect from the list (Priority: P1)

**Acceptance Scenarios**:

1. **Given** an invoice that is not fully paid, **When** "Thu đủ" is pressed in the list, **Then** the amount is shown and one tap on transfer or cash records all of it, dated today.
2. **Given** that button is pressed twice, **When** the requests arrive, **Then** the money is recorded once.
3. **Given** a partial payment or another date, **When** it is needed, **Then** a link leads to the full form.

## Requirements

- **FR-001**: The total shown while typing and the invoice saved MUST come from the same function in `src/domain/billing`.
- **FR-002**: The server MUST check everything again on saving.

## Assumptions

- Usage is unusual when it is more than twice the median of the last six months and at least 50 kWh above it.
- The settlement keeps its preview step: it has more fields and ends the contract.
