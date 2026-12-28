# Feature Specification: Legacy Style

**Feature Branch**: `feat/011-legacy-style`
**Created**: 2026-12-28
**Status**: Done
**Input**: "Look at the old interface and imitate its style, the current one is not pretty enough."

## User Scenarios & Testing

### User Story 1 - Feel at home (Priority: P1)

The owner used the legacy app for years and finds things where they were.

**Acceptance Scenarios**:

1. **Given** a computer, **When** any screen is open, **Then** it has the legacy header (logo, name, role, account button) and the strip of menu icons on the left, which opens under the mouse or the keyboard.
2. **Given** a phone, **When** the menu button is pressed, **Then** the menu slides in from the left with the user's name on a blue background.
3. **Given** a list, **When** it is shown on a computer, **Then** it is a table with coloured labels and square icon buttons. On a phone each row is a card.

### User Story 2 - Find a row by typing (Priority: P2)

**Acceptance Scenarios**:

1. **Given** the list of rooms, tenants, contracts or invoices, **When** part of a name or a room number is typed, **Then** only matching rows stay.
2. **Given** a name with accents, **When** it is typed without them, **Then** it is still found.

### User Story 3 - Start an invoice from the invoice screen (Priority: P2)

**Acceptance Scenarios**:

1. **Given** the invoice screen, **When** "Tạo hóa đơn" is pressed, **Then** the owner chooses a room and goes on to its invoice.

## Requirements

- **FR-001**: Colours of text MUST stay readable. The yellow text on yellow of the legacy app is replaced by a dark one.
- **FR-002**: Every icon button MUST have a name for screen readers and a tooltip.
- **FR-003**: Phone numbers and national IDs are not searchable, since lists only hold their masked form.

## Assumptions

- Forms stay pages of their own instead of pop-ups, so that the back button and links work.
- Sorting menus and "In ảnh" of lists are left out until the owner asks for them. Lists are sorted by room, or newest first.
