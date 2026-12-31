# Owner privacy mode and contact lookup

Production uses V1.5 exclusively. Enforce the mode for mutations on the
server and omit the mode selector when fixed. Exercise the same mode on
synthetic Staging through optional server configuration.

Handle contact lookup in Room Ledger. Give the caller a link to the
tenant's existing masked contact card when exactly one tenant mention
resolves. Keep sensitive input and contact references out of provider
history. The tenant schema has no address field. Do not add a migration.

Verification covers fixed mode, incompatible existing threads, and contact
requests.
