# Feature Specification: Light and Dark Theme

**Feature Branch**: `feat/025-dark-theme`
**Created**: 2026-12-28
**Status**: Done
**Input**: "Add a dark and a light theme that follow the system, as Claude Code does."

## User Scenarios & Testing

### User Story 1 - Follow the device (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a device in dark mode, **When** any page opens, also the login page, **Then** it is dark from the first paint.
2. **Given** an open page, **When** the device changes its mode, **Then** the page follows without a reload.

### User Story 2 - Choose for this device (Priority: P2)

1. **Given** the account menu, **When** "Sáng" or "Tối" is chosen, **Then** the app keeps it on this device, whatever the system does.
2. **When** "Theo hệ thống" is chosen, **Then** the app follows the system again.

## Requirements

- **FR-001**: Text MUST have a contrast of at least 4.5 to 1 in both themes.
- **FR-002**: The invoice picture and anything printed stay light.

## Assumptions

- The choice belongs to the device, not to the account.
