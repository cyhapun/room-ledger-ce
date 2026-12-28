# Feature Specification: Income by Room and Length of Stay

**Feature Branch**: `feat/026-room-charts`
**Created**: 2026-12-28
**Status**: Done
**Input**: "Add to the dashboard a chart of the income by room, by the person who signed the contract, and a chart of who has stayed the longest."

## User Scenarios & Testing

### User Story 1 - See which room earns the most (Priority: P1)

**Acceptance Scenarios**:

1. **Given** the first page, **When** a range is chosen (30 days, 6 months, 1 year, all), **Then** each contract has a bar with the room, who signed and the money received, the highest first.
2. **Given** two contracts of one room, **When** both paid in the range, **Then** each has its own bar, and the one that ended is marked.
3. **Given** any range, **Then** the bars add up to the income chart of the same range.

### User Story 2 - See who has stayed the longest (Priority: P1)

1. **Given** the current contracts, **When** the first page opens, **Then** they are listed by the time since they started, the longest first, in years and months.

## Requirements

- **FR-001**: Income has the meaning it has in the income chart: money received on the day it was paid, without deposits that are given back.
- **FR-002**: Six bars are shown at first, and all of them on request, to keep the page short on phones.

## Assumptions

- A current contract without income in the range is listed with 0. One that ended is left out then.
- The stay is counted from the start of the current contract. Tenants who left are not listed.
