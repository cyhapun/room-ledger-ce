# Implementation plan

Add nullable session fields, update transient restore SQL in both repositories,
then deploy the additive migration before the app. Use browser event sampling
and a same-origin authenticated POST. Derive identity from the cookie, time
from the server and geographic labels from Vercel headers. Enforce throttling
in SQL. Format device badges on the server and show the current request on
the security page. Test with synthetic sessions and restore fixtures.

## Analysis

The fixed 24-hour cookie, role checks and revocation remain independent of
activity. No background polling. Exclude sessions from all archives and
recreate the empty table at restore. An old app can run on the new schema.
Rollback by restoring the previous deployment, retaining nullable columns.
