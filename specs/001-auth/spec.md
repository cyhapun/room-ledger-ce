# Feature Specification: Sign-in and Roles

**Feature Branch**: `feat/001-auth`
**Created**: 2026-12-28
**Status**: In progress
**Input**: Staff sign in with their legacy accounts. Every action depends on a role.

## User Scenarios & Testing

### User Story 1 - Sign in with an existing account (Priority: P1)

Staff enter the username and password they already use and reach the app.

**Why this priority**: Nothing else can be used safely without it.

**Independent Test**: Load an account with a legacy password hash and sign in.

**Acceptance Scenarios**:

1. **Given** an account carried over from the legacy app, **When** the correct password is entered, **Then** the user is signed in and the stored hash is replaced by a stronger one.
2. **Given** a wrong password or an unknown username, **When** the form is submitted, **Then** the same message appears in both cases.
3. **Given** five attempts within a minute from one address, **When** a sixth is made, **Then** it is refused, even with the correct password.
4. **Given** nobody is signed in, **When** the home page is opened, **Then** the sign-in page appears.

### User Story 2 - Create the first administrator (Priority: P1)

The person installing the app creates the first administrator from the command line.

**Why this priority**: The legacy app created one with a published password. The new app must have no default account.

**Independent Test**: Run the command on an empty database, then sign in.

**Acceptance Scenarios**:

1. **Given** no accounts, **When** the command runs with a username and password, **Then** an administrator exists.
2. **Given** a password shorter than 10 characters or a username already in use, **When** the command runs, **Then** it fails with the reason and writes nothing.

### User Story 3 - Limit actions by role (Priority: P1)

`admin` may do everything, `manager` everything except managing accounts, and `user` may only read.

**Why this priority**: In the legacy app any role could delete invoices.

**Independent Test**: Check each role against each permission.

**Acceptance Scenarios**:

1. **Given** a `user`, **When** they attempt any write, **Then** the server refuses.
2. **Given** a `manager`, **When** they manage accounts, **Then** the server refuses.

### Edge Cases

- A malformed stored hash fails sign-in instead of raising an error.
- Legacy usernames may be a single character or contain Vietnamese letters.
- Usernames are matched without regard to case. Accounts that differ only by case are reported by the import (`002`).
- The app has no sign-up, email or password reset flow. Those endpoints must not be reachable.

## Requirements

- **FR-001**: The system MUST accept legacy PBKDF2 hashes and replace them after a successful sign-in.
- **FR-002**: The system MUST NOT reveal whether a username exists.
- **FR-003**: The system MUST limit sign-in attempts per address, across all server instances.
- **FR-004**: Sessions MUST expire after 7 days without use and end on sign-out.
- **FR-005**: The system MUST NOT create any account by itself.
- **FR-006**: Every role MUST map to an explicit list of permissions checked on the server.

### Key Entities

- **User**: username, display name, role.
- **Credential**: password hash belonging to a user.
- **Session**: a signed-in browser with an expiry.

## Success Criteria

- **SC-001**: Every legacy account that works today signs in without a password reset.
- **SC-002**: No route is reachable without a session except the sign-in page and its endpoint.

## Assumptions

- Managing accounts in the UI is a later feature.
