# Implementation Plan: Tenants and Contracts

**Branch**: `feat/005-contracts` | **Date**: 2026-12-28 | **Spec**: [spec.md](./spec.md)

## Decisions

| Decision                                                                  | Reason                                                                       |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Number fields on the edit form are empty, with the masked value as a hint | Full numbers never reach the browser by accident                             |
| Creating a contract locks its room                                        | Two requests cannot rent it twice, and the database constraint backs this up |
| One form for creating and editing                                         | The fields that invoices rely on disappear once there is an invoice          |

## Constitution Check

- II: overlapping contracts are rejected by the database.
- III: tenants are archived, contracts end through settlement.
- VI: numbers are encrypted, masked and logged when shown.
