# Installation-specific assistant knowledge

Branch `feat/065-assistant-knowledge` · Draft for owner review · Spec Kit 065

## User scenarios and independent acceptance tests

### US1 · P1 · Preserve existing guidance

An operator moves the existing assistant library into the installation's PostgreSQL database. Given an empty library, a dry run reports all source IDs, missing references, stale text and conflicts without writes. Importing twice preserves identical versions and local edits. Interrupted imports leave the previous active library intact. Only the owner can approve revised business wording.

### US2 · P1 · Use the right guidance

An authorized user asks a question, follows up about a different period and switches rooms. The assistant can discover a new topic without a deploy, choose relevant guidance and use ledger tools for current facts. A disabled topic disappears on the next turn. Old conversations still open. A missing rule produces an honest explanation or clarification. A missing tool cannot be granted through a document.

### US3 · P1 · Manage knowledge

An administrator creates a draft, checks a diff and preview, publishes it, disables it and restores an earlier version. A draft never changes active answers. A concurrent edit is reported before saving. Managers, viewers and trial users cannot administer the library. Direct API requests enforce the same policy.

### US4 · P2 · Operate independently

Two installations with the same code can publish different answers to a synthetic question. A new installation can start empty or opt into a fictional starter library. A trial session only sees eligible demo guidance. An operator can restore the active version from a backup on an isolated database.

## Functional requirements

- FR1. Store guides, workflow rule text, searchable metadata, examples, optional owner instructions and provenance per installation. Keep a revision history and an explicit active selection.
- FR2. Preserve source IDs and wording on import. Use a private input for existing installations. Keep evaluation cases separate from material available for retrieval.
- FR3. Allow new topics and discover them dynamically. Bound the catalog and returned passages. Resolve selected IDs and applicable workflow guidance on the server.
- FR4. Protect publication and revision changes with administrator authorization and concurrency checks. Archive by default. Show the effective version and proposed changes.
- FR5. Retain server control of permissions, calculation, workflow transitions, privacy, validation and the final confirmation button. Treat document text as reference material.
- FR6. Exclude private inputs from repository files, logs, client bundles and build artifacts. Send only the selected approved text and minimal discovery metadata to the configured provider. Keep current demo limits.
- FR7. Support a reversible cutover, isolated restore, explicit failure states and a zero-incremental-spend rollout.

## Scope decisions for review

One knowledge library per existing installation database. Any future shared multi-property hosting requires explicit property isolation first. Administrator publication is manual. The first editor accepts text and Markdown. File uploads, automatic learning from chats, embeddings, billing changes, Git history rewriting and a new repository are outside scope.

## Success criteria

1. All 8 guide IDs, 11 rule IDs and 30 case IDs accounted for by category. Every imported version matches its canonical source digest. Zero duplicate revisions on replay.
2. All approved deterministic scenarios pass, including final confirmation and session isolation. Every conflicting or stale source has an owner disposition before activation.
3. New content is discoverable next turn without deploy. Disabled, draft, foreign and evaluation-only entries produce zero retrieval hits.
4. Role checks, publication rollback, backup restore and privacy tests pass. Zero unapproved schema, ledger or billing changes.
