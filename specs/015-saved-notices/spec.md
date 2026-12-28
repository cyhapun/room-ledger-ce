# Feature Specification: Saved Notices and Money Fields

**Feature Branch**: `feat/015-saved-notices`
**Created**: 2026-12-28
**Status**: Done
**Input**: "Say that it was saved after every change, and add the dots while an amount is typed."

## User Scenarios & Testing

### User Story 1 - Know that a change was saved (Priority: P1)

**Acceptance Scenarios**:

1. **Given** any form, **When** it is saved, **Then** a short message says what was done and disappears by itself.
2. **Given** a form that is refused, **When** it is sent, **Then** no such message is shown, only the error in the form.
3. **Given** a message was shown, **When** the page is loaded again, **Then** it is not shown again.

### User Story 2 - Read an amount while typing it (Priority: P2)

**Acceptance Scenarios**:

1. **Given** an amount field, **When** 1500000 is typed, **Then** it reads 1.500.000 and the cursor stays where it was.
2. **Given** something that is not a whole number, such as 1,5, **When** it is typed, **Then** it is left as typed and refused on saving.

## Requirements

- **FR-001**: The message MUST NOT contain the name, phone number or national ID of a tenant, because it travels in a cookie.
