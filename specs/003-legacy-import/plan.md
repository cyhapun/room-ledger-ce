# Implementation Plan: Legacy Import

**Branch**: `feat/003-legacy-import` | **Date**: 2026-12-28 | **Spec**: [spec.md](./spec.md)

## Decisions

| Decision                                                                                                       | Reason                                                                                            |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Read `.bson` files with the `bson` package                                                                     | It is the format of the backup the owner must make anyway, and the live database is never at risk |
| A pure function turns the legacy collections into rows and issues                                              | Every odd case is testable without a database                                                     |
| The comparison derives what the legacy app shows from its own code, not from the conversion                    | A mistake in the conversion shows up as a difference                                              |
| Import, compare, then commit in one transaction. Without `--commit` it is rolled back                          | A dry run checks exactly what would be saved                                                      |
| AES-256-GCM for encryption and HMAC-SHA-256 for lookups, with separate keys derived from `DATA_ENCRYPTION_KEY` | Standard primitives in Node; a lookup digest cannot be reversed without the key                   |
| Contracts of a room may share a day                                                                            | Tenants move out and in on the same day, when contracts change hands                              |
| Readings without an invoice are flagged                                                                        | The owner can still bill that month with the reading entered again                                |

## Structure

- `src/lib/vault.ts`: encryption
- `src/domain/legacy-import/`: `fernet`, `dump`, `values`, `convert`, `legacy-view`, `compare`, `report`, `run`
- `scripts/import-legacy.ts`: the command

## Constitution Check

- II: imported rows that break a rule carry `needs_review`.
- III: read-only source and verbatim copies.
- IV: tests come first, with made-up people only.
- VI: encrypted at rest; the report holds rooms, months and record ids.
