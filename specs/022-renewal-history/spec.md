# Feature Specification: Expiring Contracts and Renewal History

**Feature Branch**: `feat/022-renewal-history`
**Created**: 2026-12-28
**Status**: Done
**Input**: "Remind me of contracts that are about to expire, with a button to renew, and keep the renewals in a history like the one of the invoices."

## User Scenarios & Testing

### User Story 1 - Be reminded in time (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a contract whose agreed end is at most 30 days away, **When** the first page or the contract list opens, **Then** it is listed with the days left and a button to renew.
2. **Given** contracts past their agreed end, **When** the reminder is shown, **Then** they follow the ones that are about to expire.
3. **Given** a renewed contract, **When** the list is shown again, **Then** it is no longer in the reminder.

### User Story 2 - Look back at the renewals (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a contract that was renewed, **When** it is opened, **Then** the first term and every renewal are listed, newest first, with the day it was recorded.
2. **Given** a renewal with a wrong date, **When** the end is changed with "Sửa", **Then** the last renewal shows the corrected end.

## Assumptions

- 30 days is enough to agree with the tenant.
- Renewals agreed before this app are not known. Contracts from the old app start with their first term.
