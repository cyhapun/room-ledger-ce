# Verification tasks

- [x] Add compatible schema and recovery DDL, verify empty session restore.
- [x] Test parsing, server-only location, ownership, throttling and expiry.
- [x] Implement visible activity reporting and responsive Vietnamese UI.
- [x] Exercise phone and desktop views and session revocation. Run full checks.

## Convergence

409 tests passed with PostgreSQL, including ownership and expiry checks.
Chrome passed at 375 and 1280 pixels. Nine demo and ten isolated backup tests
passed. The two restore definitions matched and recreated empty columns on
PostgreSQL 18. Deploy schema 0012 first, then verify the demo before promotion.
