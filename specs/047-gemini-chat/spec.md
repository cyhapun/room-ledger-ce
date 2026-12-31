# 047 — Gemini in the rehearsal chat

Use Gemini 3.5 Flash-Lite to interpret natural-language turns. Provide the model
with approved workflow guidance and synthetic task context. Treat its structured
proposal as input to the existing Room Ledger workflow. The model has no
ability to invoke a write, grant access or accept a confirmation.

On the synthetic staff-only host, accept one bounded model request per text
turn. Replace numbers with references and remove unapproved words before
transmission. Resolve proposed references against the current message.
Keep buttons and financial safeguards in the existing workflow. On provider
failure show a retryable error and leave the conversation untouched.
