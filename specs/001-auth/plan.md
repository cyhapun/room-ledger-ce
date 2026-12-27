# Implementation Plan: Sign-in and Roles

**Branch**: `feat/001-auth` | **Date**: 2026-12-28 | **Spec**: [spec.md](./spec.md)

## Summary

Add PostgreSQL through Drizzle and use Better Auth with its username plugin for sessions. Legacy hashes are verified by a custom function.

## Decisions

| Decision                                                                       | Reason                                                                       | Alternative                                         |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | --------------------------------------------------- |
| Tests and local development use PGlite, PostgreSQL compiled to run inside Node | No Docker or local server to install; the same migrations run everywhere     | Docker Compose                                      |
| `pg` driver in production                                                      | Works with any PostgreSQL provider                                           | Neon's own driver                                   |
| Only three auth endpoints are exposed                                          | Better Auth ships many more that this app does not need                      | Listing endpoints to disable, which misses new ones |
| The form posts to the auth endpoint                                            | Better Auth applies rate limits to HTTP requests, not to direct server calls | Server Action                                       |
| Rate limit counters are stored in the database                                 | Serverless instances do not share memory                                     | In-memory counters                                  |
| Cache Components is turned off                                                 | Every page needs a session and shows live billing data                       | Suspense boundaries on every page                   |

Better Auth requires an email address. Users get `<id>@users.invalid`, which can never receive mail.

## Constitution Check

- II: username, email and session token are unique in the database; role is a database enum.
- VI: permissions are checked on the server.
- VII: failed sign-in and failed commands report an error.
- VIII: only libraries used by this feature are added.

## Structure

```text
src/db/                    schema, migrations, connection, test database
src/lib/auth/              password, permissions, auth setup, session helpers
src/domain/accounts/       account creation
src/app/login/             sign-in page
src/app/api/auth/[...all]/ auth endpoint
scripts/create-admin.ts    first administrator
```
