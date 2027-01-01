# Implementation plan

Reuse assistant and billing services in transaction-scoped PostgreSQL tables.
Save encrypted session changes and use database counters for provider calls.
Keep the database fingerprint and assistant configuration in server-side
environment settings.

To enable guests, apply `scripts/cloud/guest.sql` only to a separate synthetic
database. Grant the demo application role SELECT, INSERT, UPDATE and DELETE
on the new workspace table, along with temporary-table privileges on that
database. Enable the existing assistant switches and `ASSISTANT_GUEST=1`
on the isolated demo deployment. Keep the switch at zero on other deployments.
