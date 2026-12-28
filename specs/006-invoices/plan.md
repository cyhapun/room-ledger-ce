# Implementation Plan: Invoices and Payments

**Branch**: `feat/006-invoices` | **Date**: 2026-12-28 | **Spec**: [spec.md](./spec.md)

## Decisions

| Decision                                                              | Reason                                                        |
| --------------------------------------------------------------------- | ------------------------------------------------------------- |
| The server draws the invoice as a PNG, and printing prints that image | One layout for sending and printing, the same on every phone  |
| `uqr` makes the QR code from a VietQR text built here                 | The legacy app sent the account and amount to another website |
| `@fontsource/inter` supplies the font of the image                    | The built-in font has no Vietnamese letters                   |
| Preview and issue share one function                                  | The amounts checked are the amounts saved                     |

## Constitution Check

- I: the preview is calculated on the server by the billing module.
- III: invoices are voided and payments reversed, never deleted.
- VIII: two small libraries, each used by the invoice image.
