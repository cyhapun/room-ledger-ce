# Implementation Plan: Legacy Review

**Branch**: `feat/009-legacy-review` | **Date**: 2026-12-28 | **Spec**: [spec.md](./spec.md)

## Decisions

| Decision                                                           | Reason                                                                       |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Clear the flag inside a savepoint and let the constraints decide   | The rules are in the database already                                        |
| Only invoices refuse to be checked off while they break a rule     | A flagged invoice is left out of settlements, so its debt would be forgotten |
| Links go to the existing screens                                   | Voiding, editing and settling already work there                             |
| Phones get a "Thêm" page for screens outside the bar at the bottom | Five items is the most that fits                                             |

## Structure

- `src/domain/legacy-review/service.ts`
- `src/app/(app)/review`, `src/app/(app)/more`, `src/app/(app)/nav-items.ts`
