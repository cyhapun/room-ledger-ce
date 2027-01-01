# Guest assistant

A visitor can open a synthetic demo session, ask about the ledger, and save a
reading or invoice after confirming the draft. Only the current guest can see
their changes. Ordinary demo forms remain read-only. Guest access requires the
configured synthetic database, demo origin and explicit feature switch.

A session lasts 30 minutes and accepts ten text submissions. Each network can
start two AI sessions per UTC day. Requests to the model also have a shared
minute and daily quota. Signing out clears the private workspace.
