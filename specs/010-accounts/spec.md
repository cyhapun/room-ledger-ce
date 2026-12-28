# Feature Specification: Accounts

**Feature Branch**: `feat/010-accounts`
**Created**: 2026-12-28
**Status**: Done
**Input**: The owner manages who can sign in, as in the legacy app.

## User Scenarios & Testing

### User Story 1 - Give someone access (Priority: P1)

**Acceptance Scenarios**:

1. **Given** an administrator, **When** a name, a password and a role are saved, **Then** that person can sign in.
2. **Given** a name that is taken, in any letter case, **When** it is saved again, **Then** the app says so and keeps what was typed, except the password.
3. **Given** someone who is not an administrator, **When** they open the screen or send its forms, **Then** they are refused.

### User Story 2 - Take access away (Priority: P1)

**Acceptance Scenarios**:

1. **Given** an account in use, **When** it is locked, **Then** it is signed out everywhere and cannot sign in.
2. **Given** a locked account, **When** a new password is set, **Then** it can sign in again.
3. **Given** the only administrator who can sign in, **When** locking it or taking its role away, **Then** the app refuses.

## Requirements

- **FR-001**: Passwords MUST NOT be sent back to the browser or written to the audit log.
- **FR-002**: Every change MUST be written to the audit log.
- **FR-003**: Setting a password MUST end all sessions of the account.

## Assumptions

- The legacy app deletes accounts. Here they are locked, because the audit log refers to them.
- The legacy roles `admin` and `user` keep their rights. `manager` may also record data, but not manage accounts.
