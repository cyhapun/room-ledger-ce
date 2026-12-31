# Assistant mentions and message privacy

## Phase 1 — Mentions

A signed-in Staging editor can insert rooms, current tenants, active contracts
and recent monthly invoices with @ or the picker button. Search supports
Vietnamese without accents. Gemini receives opaque references with types and
selects tools using those references. The server resolves references against
the synthetic ledger and checks the existing draft and confirmation rules.

## Phase 2 — Manual redaction

The editor can select a text span and mask it before sending, or remove the
mask. Protected messages replace marked spans with placeholders. Manual
values remain in the current composer until send or navigation.

## Phase 3 — Preview and comparison

Show the exact current message text going to Gemini. Default to privacy on for
new chats. An editor can disable it for a separate synthetic comparison chat.
Keep the mode fixed per conversation so original-text history cannot enter a
protected chat. Existing chats remain original-text comparisons.

## Scope

These phases apply only to the synthetic Staging assistant. They use the
existing Gemini integration and no additional services. Unmarked prose is
sent verbatim. The preview covers the current message. Existing model context
and tool results may still include synthetic billing values. No rental rules
are changed. Pattern detection and production readiness are separate work.
