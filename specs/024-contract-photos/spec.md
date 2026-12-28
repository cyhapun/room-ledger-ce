# Feature Specification: Photos of the Contract

**Feature Branch**: `feat/024-contract-photos`
**Created**: 2026-12-28
**Status**: Done
**Input**: "Drop the term of the old app. I will add photos of the contracts, so give them a place. They can be added later."

## User Scenarios & Testing

### User Story 1 - Keep the paper contract with the record (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a contract, also an ended one, **When** one or more photos are chosen or taken with the phone, **Then** they appear on the contract page and open in full size.
2. **Given** a file that is not a photo, **When** it is chosen, **Then** nothing is saved and the reason is shown.
3. **Given** a wrong photo, **When** it is removed, **Then** it is no longer shown.

### User Story 2 - Read only what matters (Priority: P2)

1. **Given** a contract from the old app, **When** it is opened, **Then** the term of the old app is not shown. It stays in the database.

## Requirements

- **FR-001**: Photos MUST be encrypted at rest, since they show national IDs. They are never cached and never sent to anyone else.
- **FR-002**: Only accounts that may change records can open photos. Others see how many there are, as national IDs are masked for them.
- **FR-003**: Adding and removing photos is in the audit log. A removed photo is kept in the database.

## Assumptions

- Photos are shrunk to 2000 pixels in the browser, which keeps the text readable and drops the location stored by phones.
- At most 20 photos per contract.
- Photos are part of the database, so a backup of the database holds them.
