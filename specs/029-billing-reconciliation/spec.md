# Billing reconciliation

**Branch** `fix/029-billing-reconciliation`

## Stories

- As the owner I can issue, correct and reissue a bill with the right usage, including around a meter replacement. An unexpected jump in a correction deserves the same warning as a new bill.
- Payment history, the balance on screen, the printable image, debt and income must agree after a correction, a refund and an undo.
- A settlement uses the deposit once. A later action on an old bill must not silently invalidate that settlement. Reopening restores only the balances it took over.

## Plan and checks

Write failing tests for each financial defect first. Use synthetic contracts with known amounts. Cover partial payments, wrong indexes, changing prices, billing gaps, room changes, the monthly due date, refunds and reversals. Compare preview, stored lines, original and replacement invoices and totals. Run the browser workflows in both viewport sizes and verify CI with PostgreSQL.

## Scope

Keep the existing rent cycle, separate monthly debts, historical tariffs on corrections and owner-entered deductions. Do not touch real data, transfers or deployment.

## Decisions and implementation

- Select all outstanding water months by default. The owner can clear individual months. A missing bill triggers a warning for rent and any earlier electricity outside the final reading interval. Neither is estimated. Water for that gap is still selectable.
- Require an explicit electricity choice when prices change. Monthly entries are cumulative readings. Assign a replacement to its month. Preserve one closing reading for the meter history and store the individual quantities and prices on invoice lines. A common price applies only to this settlement.
- Recheck the displayed deposit, rates and starting reading before preview and recalculate under locks at confirmation. A change to what the owner reviewed requires another preview. Protect prior receipts until the settlement is undone. Keep monthly credits payable separately.
- Reuse the high usage confirmation when correcting a bill. Reject a lump sum as a unit price and preserve the meter boundary when reissuing a voided bill. Restore consecutive gaps in order when a later reading depends on them.
- Show zero remaining after debt transfer. Count the part of a refund above the deposit as a reduction in income, including partial returns and reversals.

## Reproducible browser example

Run `npm run check` and then `npm run test:browser` with synthetic data. Correct a paid VND 2,400,000 invoice to VND 2,190,000. Keep the VND 210,000 credit on the corrected monthly bill. With a VND 1,000,000 deposit and VND 160,000 of water, 40 kWh at 3,500 and 60 kWh at 4,000 leave VND 460,000 to return. At a shared rate of 3,700 the refund is VND 470,000. Clearing the final VND 60,000 water charge raises that refund to VND 530,000. After restoring all months and selecting monthly readings, returning the separate credit leaves VND 460,000 due to the tenant.

Chrome tests use a touch viewport and a desktop viewport. They do not exercise physical devices, banking services or a production database.
