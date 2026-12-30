# 046 — Assistant chat layout

Give staff a full conversation view with chat history, a reachable composer,
inline task actions and a visible task status. Use existing Room Ledger
colors, components and logo.

- Desktop shows conversation history beside the active transcript. On narrow
  screens, history opens on demand and closes when a thread is selected.
- Show the current workflow status and optional rule details beside the
  response and preview. Represent waiting, failure and completion in text.
  Pending status follows the actual server request.
- Scroll to new turns and keep the composer reachable. When a task has ended,
  a new message starts a fresh thread.
- Preserve the existing role checks, history, final-confirmation button and
  synthetic-only workflow. Verify at phone and desktop widths.
