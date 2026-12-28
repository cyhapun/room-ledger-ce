# Implementation Plan: Settlement Screen

**Branch**: `feat/007-settlement` | **Date**: 2026-12-28 | **Spec**: [spec.md](./spec.md)

## Decisions

| Decision                                     | Reason                                                            |
| -------------------------------------------- | ----------------------------------------------------------------- |
| Same preview and confirm steps as an invoice | One way of working, and the amounts checked are the amounts saved |
| Months of water are optional                 | The billing module knows the months not billed yet                |

## Constitution Check

- I: `previewSettlement` calculates every amount shown.
- III: canceling voids the settlement and keeps it on record.
