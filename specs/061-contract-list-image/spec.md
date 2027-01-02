# Contract list image and previous-month electricity

## Scope and clarifications

The contract list shows the closing meter index and consumption from the
previous calendar month in Vietnam, as labeled on the meter history page.
For example, in January use the December reading, keyed by December in the
ledger, regardless of the month the electricity is charged for. Use the
monthly reading for the same contract. Exclude voided readings, readings requiring review and settlements.
Missing data appears as a dash. A genuine zero remains visible. A replacement
meter contributes its recorded usage through the existing billing function.

The print button opens a PNG containing the filtered list and the same
electricity data. The image uses the existing logo, includes the period and
works for both active and ended filters. Treat it as private session data.
Guest demo exports are limited to the same synthetic workspace as the list.

## Plan and tasks

- Share loading, sorting and filtering between the list and export.
- Add two responsive columns and an authenticated, non-cacheable PNG.
- Verify readings, year boundaries and export rendering with synthetic data.
