# Feature Specification: Small screens

**Feature Branch**: `feat/013-small-screens`
**Created**: 2026-12-28
**Status**: Done
**Input**: "Improve the interface, above all for small screens. Go through every screen, find what is misaligned or unfinished, and fix it."

## User Scenarios & Testing

### User Story 1 - Work through a list on a phone (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a phone 320 to 430 pixels wide, **When** any page opens, **Then** nothing is wider than the screen and no name or amount is cut off.
2. **Given** a list, **When** it is shown on a phone, **Then** each row is a card with its status in the corner, two facts per line, and buttons with labels.
3. **Given** a record with several badges, **When** it is shown on a phone, **Then** the badges wrap inside the card.

### User Story 2 - Fill in a form with one hand (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a form on a phone, **When** it is shown, **Then** its buttons share the whole width.
2. **Given** a page that belongs to another one, **When** it opens, **Then** a link above the title leads back.

### User Story 3 - Use a tablet or a computer (Priority: P2)

**Acceptance Scenarios**:

1. **Given** a screen narrower than 1280 pixels, **When** a list is shown, **Then** it uses cards, because the buttons of a table would be off screen.
2. **Given** a computer, **When** a form is shown, **Then** it stands in the middle of the page.

## Requirements

- **FR-001**: No page MUST scroll sideways at 320, 360, 430, 768, 1024 or 1280 pixels.
- **FR-002**: Buttons and links used on their own MUST be at least 36 pixels high on a phone.
- **FR-003**: An address that does not exist MUST be answered in Vietnamese.
- **FR-004**: Amounts and business rules MUST NOT change.

## Assumptions

- The colours, cards and menu of the legacy style stay as they are.
