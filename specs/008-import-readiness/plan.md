# Implementation Plan: Import Readiness

**Branch**: `feat/008-legacy-readiness` | **Date**: 2026-12-28 | **Spec**: [spec.md](./spec.md)

## Decisions

| Decision                                                                     | Reason                                                                                 |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Back up with the `mongodb` driver, as raw BSON                               | `mongodump` is not installed, and raw bytes cannot lose a type                         |
| Driver 7, not 8                                                              | `better-auth` does not accept version 8 as a peer                                      |
| A list of every field the legacy app has written, taken from its git history | Anything else is worth telling the owner                                               |
| The comparison reads amounts more strictly than the conversion               | A value the conversion could not read is then a difference, and blocks the save        |
| Prices become ordinary tariffs                                               | Billing needs no special case for imported data                                        |
| `legacy_issues` has no foreign keys                                          | An issue can be about a record that is not in the new database, such as a lost payment |

## Constitution Check

- II: a replaced contract gets an end, so the rule against overlaps applies to it.
- III: read-only source; nothing is dropped without being reported.
- IV: tests cover every rule above, with made-up people only.
- VI: the report and the issues hold rooms, months and record ids.
