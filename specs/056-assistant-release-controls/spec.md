# Assistant release controls

## Scope and clarifications

An owner can disable assistant access across navigation, page, actions and API.
Staging keeps its synthetic database guard. A live pilot requires an explicit
owner account, administrator role, server-enforced V1.5, a reviewed outbound
policy and a separate release decision. Preserve confirmation before writes.

## Plan and tasks

- Centralize access and test denial for guests, other accounts and disabled environments.
- Check the backup credential on synthetic Staging through an authenticated
  administrator request for model metadata. Keep provider bodies private.
- Run the focused V1.5 scenarios and compare synthetic invoice snapshots.
- Record unresolved release conditions before considering live deployment.

## Analysis

A metadata check establishes model visibility only. A quota response pauses
generation. Changing credentials to repeat a quota-limited request is excluded.
A client-side mode selector alone cannot enforce the policy.
