# Feature Specification: Tenants and Contracts

**Feature Branch**: `feat/005-contracts`
**Created**: 2026-12-28
**Status**: In progress
**Input**: Screens to keep tenants and to rent a room to them.

## User Scenarios & Testing

### User Story 1 - Keep tenants (Priority: P1)

The owner adds tenants and finds them again. National IDs and phone numbers stay hidden until asked for.

**Independent Test**: Add a tenant, see masked numbers in the list, show the full numbers on the tenant page.

**Acceptance Scenarios**:

1. **Given** a tenant with an ID and a phone number, **When** the list opens, **Then** only the last digits show.
2. **Given** an account that can change records, **When** it asks for the full numbers, **Then** they show and the request is logged.
3. **Given** a view-only account, **When** it asks for the full numbers, **Then** it is refused.
4. **Given** a national ID already in use, **When** it is saved again, **Then** the message names the other tenant.
5. **Given** a tenant in an active contract, **When** someone hides the tenant, **Then** it is refused.

### User Story 2 - Rent a room (Priority: P1)

The owner picks a room and one or more tenants, and agrees rent, deposit and dates.

**Independent Test**: Create a contract and see the room as rented.

**Acceptance Scenarios**:

1. **Given** a room is picked, **When** the form shows, **Then** its price and last meter index are filled in and can be changed.
2. **Given** several people, **When** the contract is saved, **Then** the first one is named on invoices.
3. **Given** a room that is still rented on the start date, **When** the contract is saved, **Then** it is refused.
4. **Given** an active contract, **When** its rent changes, **Then** later invoices use the new rent and earlier ones do not change.
5. **Given** a contract with invoices, **When** it is edited, **Then** its room, start date and first meter index cannot change.

## Requirements

- **FR-001**: Every write MUST check permissions on the server and add an audit entry without IDs or phone numbers.
- **FR-002**: Pages MUST NOT send full numbers to the browser unless they were asked for.
- **FR-003**: Records that the import marked for review MUST be recognizable in the lists.

## Assumptions

- A tenant may be saved without a national ID and complete it later. The contract does not require it.
- A tenant may rent more than one room.
- An agreed end date is optional. Passing it does not end the contract.
