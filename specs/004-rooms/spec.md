# Feature Specification: App Shell, Rooms and Prices

**Feature Branch**: `feat/004-rooms`
**Created**: 2026-12-28
**Status**: Implemented
**Input**: The first real screens: navigation, the list of rooms, and the electricity and water prices.

## User Scenarios & Testing

### User Story 1 - Manage rooms (Priority: P1)

The owner sees every room with its price and whether it is rented, and adds or changes rooms.

**Independent Test**: Add a room, change its price and find both in the list.

**Acceptance Scenarios**:

1. **Given** a new room number, **When** it is saved, **Then** it appears in the list as empty.
2. **Given** a number already in use, **When** it is saved, **Then** a message says so and the form keeps what was typed.
3. **Given** a rented room, **When** its price changes, **Then** the tenant keeps the rent of their contract.
4. **Given** a room without an active contract, **When** it is taken out of use, **Then** it leaves the list and its history remains. It can be put back.
5. **Given** a rented room, **When** someone tries to take it out of use, **Then** it is refused.

### User Story 2 - Set prices (Priority: P1)

The owner enters electricity and water prices with the date they apply from.

**Independent Test**: Enter prices and find them used by an invoice.

**Acceptance Scenarios**:

1. **Given** new prices from a date, **When** they are saved, **Then** utilities used from that month on use them, and earlier invoices do not change.
2. **Given** prices for one room, **When** that room is billed, **Then** they replace the general prices.
3. **Given** prices for a date that already has some, **When** they are saved, **Then** it is refused.

### User Story 3 - Move around on any device (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a computer, **When** a page opens, **Then** the menu is on the left and lists are tables.
2. **Given** a phone, **When** a page opens, **Then** the menu is at the bottom and lists are cards, without sideways scrolling.
3. **Given** a view-only account, **When** a page opens, **Then** it shows no buttons that change data, and the server refuses such changes.

## Requirements

- **FR-001**: Every write MUST check permissions on the server and add an audit entry.
- **FR-002**: Whether a room is rented MUST be derived from its contracts.
- **FR-003**: Prices MUST apply from the first day of a month, because a month of utilities has one price.
- **FR-004**: A price MUST NOT be changed or removed once an invoice could have used it. A new one is added instead.

## Success Criteria

- **SC-001**: Both stories work on a phone and a computer.

## Assumptions

- Support both phones and computers.
- A new room price applies to new contracts only.
- The meter index is entered with the contract, not with the room.
