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

## Regression checks

- Refuse stale room, tenant and account edits, including lock, password and archive changes. Check the expected state while holding the row lock. PostgreSQL row versions last only for the form interaction. Contract edits also compare the occupants and signer.
- Reject a second invoice for a billed month and reject quick collection after a partial payment elsewhere. Cancel starts a fresh confirmation. Quick collection initially focuses the cancel button.
- Check the selected photos before uploading. If the connection fails during upload, ask the owner to verify which photos arrived. Keep full contact details hidden until requested and let the owner mask them again.
- Confirm dropping an agreed end date. Remove a mistaken draft charge without reusing its value. Require a fresh settlement preview after an edit. Restore archived records explicitly before undoing a settlement. Keep all debt offsets intact on rejection.
- Test against the production build on loopback with synthetic records. Chrome emulates touch and desktop viewports. These checks do not cover physical devices, Safari, actual bank transfers or sharing with another app.
