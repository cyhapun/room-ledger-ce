# Feature Specification: Room Overview and a Shorter Dashboard

**Feature Branch**: `feat/017-room-overview`
**Created**: 2026-12-28
**Status**: Done
**Input**: "Opening a room shows the tenant, contract, debt and invoices. The dashboard starts with the rooms to bill and the rooms that owe money, without repeated or rarely used figures."

## User Scenarios & Testing

### User Story 1 - Everything about one room (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a rented room, **When** it is opened, **Then** its tenants, contract terms, debt, last meter index and invoices are on one page, each with a link to its own page.
2. **Given** an empty room, **When** it is opened, **Then** it offers to rent it out and still lists former tenants.
3. **Given** a former tenant who still owes money, **When** the room is opened, **Then** that debt is shown next to that tenant, not added to the debt of the current one.
4. **Given** a read-only account, **When** it opens a room, **Then** it sees the page without buttons that change anything.

### User Story 2 - See what needs doing first (Priority: P1)

**Acceptance Scenarios**:

1. **Given** the first page, **When** it opens, **Then** rooms to bill and rooms that owe money come before every chart, and both can be dealt with from there.
2. **Given** more rooms than fit, **When** the page opens, **Then** the first six are shown with a link to all of them.

## Requirements

- **FR-001**: A figure MUST appear once on the dashboard.

## Assumptions

- Left out because they repeat the menu, another page or another figure: shortcuts, average room price, electricity and water price, number of accounts, and the charts "Tình trạng phòng", "Hóa đơn" and "Khách thuê".
- The reminder on the contract list repeated the one on the invoice list and is left out too.
