# Safe edits and recovery from mistakes

**Branch** `fix/028-safe-record-edits`

## Stories

- An owner can correct a form without silently undoing newer edits made in another tab. A contract edit must keep new occupants and renewals unless the owner reviews and changes the current record.
- An owner can cancel a destructive action, tell which record is affected and see whether saving succeeded. Removing an occupant or an image must preserve the underlying tenant or file.
- An owner can return from a settlement to a usable contract. Reopening must respect room availability and active tenant rules.
- A manager can use the daily screens, a viewer can only read, and an administrator can recover an account. Sensitive data must remain masked until requested.

## Verification plan

Use only generated records in an isolated database. Reproduce defects first. Run the same browser scenarios at phone and desktop widths, including bad inputs, corrections, cancellation, stale tabs, history, invoice images, readings, prices, search and access control. Recheck totals and data after navigation. Run the full checks and review the diff.

## Assumptions

Keep the existing billing rules, account permissions and retention policy. No real transfers, tenant contact, deployment or changes to legacy data.
