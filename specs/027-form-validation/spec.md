# Form validation and invoice safeguards

**Branch** `fix/027-form-validation`

## User stories

1. As the owner, I can type, paste and edit amounts and readings. Invalid
   input stays visible, with a Vietnamese explanation. A corrected form keeps
   the other entries. Removing a new tenant row and adding another starts with
   empty fields.
2. Before issuing or correcting a bill, I can check the usage and total.
   A low index, invalid replacement reading or amount too large to save
   cannot produce a misleading preview or a database error.
3. If a price, reading, payment or debt changes in another tab, I can review
   the updated figures before saving a different bill or settlement.
4. I can undo mistakes without losing history. Retrying a payment cannot
   silently accept different details. A paid invoice cannot be voided while
   it still has active transactions, even if their amounts cancel out.

## Requirements and checks

- Use the same whole-number parsing on the server and in live previews.
  Keep existing grouped integer formats. Do not turn a decimal into an integer
  by stripping a typed or pasted dot.
- Apply the same meter range when starting a contract and billing it.
  Require confirmation of the actual unusual usage again on the server.
- Recheck previews under the existing transaction locks. Never commit a
  partial write on failure. Keep the existing correction and reversal history.
- Test invalid and repeated submissions first. Exercise creation, correction,
  cancellation, restoration and validation on narrow and wide screens with
  synthetic data. Run the full project checks.

## Browser regression checks

Checked in local Chrome with a separate PGlite database, a temporary administrator
and synthetic records. Each width covers the scenarios listed in its row.

| Width          | Checks                                                                                                                                                                                                                                                                     |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 320 px         | Reissue a void invoice. Preview a settlement with an incomplete charge, correct it, toggle replacement, record a payment in a second tab, preview again, settle, then void and verify the restored debt.                                                                   |
| 360 px         | Remove an unused tariff, reject removal of a used one, archive and restore an empty room and an inactive tenant.                                                                                                                                                           |
| 375 px         | Reject a decimal price, a duplicate room, an invalid birth year and an oversized starting index. Retry a contract after removing a tenant row. Issue the first month, two regular months and one with unusual consumption. Toggle meter replacement and check the preview. |
| 390 and 430 px | Open an already billed month from an old link. Void a middle month, follow its settlement warning and reissue it with a matching index. At 430 px also check that two tabs cannot record payments against the same stale balance.                                          |
| 1280 px        | Reject overpayment, collect part of the bill, block a stale correction, correct the bill, reverse payment and void while keeping the original records.                                                                                                                     |

## Assumptions

- No changes to billing periods, the unusual usage threshold, rent, deposits,
  debt treatment, permissions or retention. The existing meter limit is
  99,999,999. Invoice lines must fit the existing PostgreSQL integer columns.
