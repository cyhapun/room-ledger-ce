# Implementation Plan: Billing Core

**Branch**: `feat/002-billing-core` | **Date**: 2026-12-28 | **Spec**: [spec.md](./spec.md)

## Decisions

| Decision                                                                                                           | Reason                                                                                   |
| ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Pure functions build invoice lines; services load data, lock rows and save                                         | Money rules are testable without a database                                              |
| Partial unique indexes skip void and flagged rows                                                                  | A voided invoice can be reissued, and duplicate legacy invoices can be imported          |
| An exclusion constraint on room and date range prevents overlapping contracts                                      | A check in code cannot stop two simultaneous requests                                    |
| Services lock the contract or invoice row before calculating                                                       | The amount due cannot change between reading and writing                                 |
| The unit price is stored on the reading and the invoice line                                                       | Later price changes do not alter past invoices                                           |
| A settlement holds the whole deposit as a negative line, so its total may be negative: money owed to the tenant    | One formula for every outcome, and refunds are recorded like payments                    |
| Old debts become settlement lines, and each old invoice is closed by a payment of method `settlement` linked to it | The debt is counted once, cash reports can skip these entries, and voiding can undo them |
| The first reading starts from an index stored on the contract                                                      | No mutable "current index" on the room, which the legacy app corrupted                   |

## Constitution Check

- I: `src/domain/billing/calculate.ts` is the only place that computes money.
- II: uniqueness, overlap, index order and line amounts are database constraints.
- III: there is no delete operation.
- IV: tests come first and cover the legacy defects.
- VIII: no screens and no repository layer; services use Drizzle directly.
