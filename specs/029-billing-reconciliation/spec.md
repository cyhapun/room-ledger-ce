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
