# 037 Contract details in dashboard rankings

Compare the income earned by each tenancy and the
duration of current stays without leaving the dashboard.

## Acceptance criteria

- Label each chart by its grouping. Only the contract income ranking defaults
  to all dates. Keep the existing six-row preview, controls and income math.
- Hovering a row, tapping it or activating it with the keyboard opens the
  matching contract. Include the room, signer, status, start, planned or
  actual end, elapsed time, monthly rent and a link to the contract.
- Distinguish the selected income range and the dates of its first and last
  nonzero entries from the rental period. Never imply a receipt on a zero
  activity contract. Keep separate contracts for a room distinct.
- Allow dismissal by Escape, close button and outside tap. Stay inside the
  viewport. Do not expose identity documents, phone numbers or financial notes.

## Clarifications

All dates refers to the filter, not expanding the list. A planned end date
does not end an active tenancy. Use the same Vietnam business date as the
dashboard. Only recorded amounts can be displayed.
