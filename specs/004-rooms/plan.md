# Implementation Plan: App Shell, Rooms and Prices

**Branch**: `feat/004-rooms` | **Date**: 2026-12-28 | **Spec**: [spec.md](./spec.md)

## Decisions

| Decision                                                                                 | Reason                                                                 |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Forms are pages with Server Actions, not dialogs                                         | They work well on a phone, have an address and need little client code |
| Expected errors are returned from the action and shown in the form with the values typed | Nothing has to be typed twice                                          |
| Lists render twice, as cards and as a table, chosen by CSS                               | No layout jump and no client code                                      |
| Prices can only be added                                                                 | Past invoices keep the price they used, and the history stays readable |

## Constitution Check

- II: number and date uniqueness are database constraints. Occupancy is derived.
- III: rooms are archived, never deleted.
- VI: pages check the session; actions check permissions.
- VII: unexpected errors reach the error page.
