# Feature Specification: Lists Open on What Is Current

**Feature Branch**: `feat/020-list-defaults`
**Created**: 2026-12-28
**Status**: Done
**Input**: "The tenant list should open on 'Đang thuê', and other lists likewise, such as 'Tháng này'."

## User Scenarios & Testing

### User Story 1 - Open a list on the current records (Priority: P1)

**Acceptance Scenarios**:

1. **Given** the menu, **When** tenants or rooms are opened, **Then** "Đang thuê" is chosen. Invoices and electricity open on "Tháng này".
2. **Given** invoices of earlier months that are not settled, or empty rooms, **When** the list opens, **Then** the filter that holds them shows how many there are.
3. **Given** the unpaid invoices on the first page, **When** all are asked for, **Then** the invoice list opens on "Chưa xong".

## Assumptions

- "Tất cả" stays available as the second filter.
