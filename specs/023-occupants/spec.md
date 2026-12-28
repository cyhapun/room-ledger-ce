# Feature Specification: People Living in a Room

**Feature Branch**: `feat/023-occupants`
**Created**: 2026-12-28
**Status**: Done
**Input**: "One person signs the contract, but several live in the room, such as the parents. Show them with the room."

## User Scenarios & Testing

### User Story 1 - Know who lives in a room (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a rented room, **When** it is opened, **Then** everyone living there is listed. The one who signed comes first and is marked.
2. **Given** a rented room, **When** someone is added with a name, and optionally the relation, phone number and national ID, **Then** they are listed with the room, its contract and the tenants.
3. **Given** someone who moved out, **When** they are removed from the room, **Then** they stay in the tenant list and the change is in the audit log.
4. **Given** the room list, **Then** it shows how many people live with the one who signed.

## Requirements

- **FR-001**: The person who signed cannot be removed. Another signer is chosen with "Sửa" on the contract.
- **FR-002**: The people of an ended contract cannot be changed.

## Assumptions

- The number of people does not change any amount. Water stays a fixed fee per room.
