# Feature Specification: Repeated Records

**Feature Branch**: `feat/014-repeated-records`
**Created**: 2026-12-28
**Status**: Done
**Input**: "When there are two, delete the first, the second is the main one. A month has only one, and the newest is right. Unpaid ones may well be those first ones."

## User Scenarios & Testing

### User Story 1 - Import what was saved twice only once (Priority: P1)

The legacy app saved a record again on a double click.

**Acceptance Scenarios**:

1. **Given** two open contracts of one tenant for one room and start date, **When** they are imported, **Then** only the last one is, with the invoices of both.
2. **Given** two invoices of one contract and month, the first without money, **When** they are imported, **Then** the first is void and the tenant owes only the last.
3. **Given** a reading saved again without usage, **When** it is imported, **Then** the month has one reading, with the usage that was billed.
4. **Given** two readings of one month from the same index, **When** they are imported, **Then** the last one counts.

## Requirements

- **FR-001**: Every record left out or voided MUST be listed by `npm run check-legacy`, and its verbatim copy MUST be kept.
- **FR-002**: An earlier invoice with money on it MUST NOT be voided. Both are flagged and the owner decides.
- **FR-003**: A settlement and a monthly invoice of one month MUST NOT count as repeated.

## Assumptions

- A reading saved again without usage starts where the first one ended. Leaving out the first would lose the usage that was billed, so the empty one is left out.
