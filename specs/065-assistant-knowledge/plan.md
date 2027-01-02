# Delivery plan · Spec Kit 065

Status: design only. Each phase depends on the preceding exit criteria. Implementation starts after review.

## Phase 1 · Inventory and approval

Trace the eight guide entries in `knowledge/assistant.json`, eleven rule labels and their maps in `src/assistant/guidance.ts`, topic enumeration in `tools.ts`, instructions in `llm.ts`, history serialization and evaluation scripts. Compare the original approved casebook C01–C30 with `casebook.test.ts`. Do not infer missing prose from test names. Inspect any additional instructions for installation-specific content.

Present a private review table of source ID, intended use, original vs proposed text and reason. Flag rehearsal wording, obsolete phase references, multiple-room queries versus one draft at a time, and capabilities the tools cannot perform. Preserve original text. Owner approves changes or archives them. Record baseline behavior with fictional data and count provider calls. Exit when every ID has a disposition.

## Phase 2 · Storage and reversible migration

Use existing Drizzle/PostgreSQL and vault facilities. Add schema only, with separate, explicitly targeted import. See data-model.md. Test import, conflicts, retry, backup and rollback in disposable databases first. Gate all writes on matching installation identity. Verify the existing backup procedure includes both tables, constraints and decryption keys through an isolated restore. Never place private inserts in a public migration.

For the owner's database import the complete reviewed source from a protected local input. For demo use independent synthetic content with equivalent structure. For new installations offer optional synthetic samples. Exit with matching digests, no ledger changes and verified recovery.

## Phase 3 · Retrieval and model integration

Today the live tool filters a fixed topic list and adds state labels. The keyword ranker is used in evaluation scripts. Replace the fixed list with authorized active metadata supplied during existing model requests. The model selects relevant IDs via search_guidance. Retain legacy topic aliases. Use deterministic keyword ranking for oversized catalogs and a bounded search tool for remaining matches. Read approved excerpts plus applicable state guidance through the same repository. Never inject evaluation cases.

Keep the base system prompt and mandatory tool constraints in code. Move owner-specific phrasing into reviewed documents. Apply V1.5, existing role checks, tool result validation and call budgets. Update all supported privacy modes, old history reads and offline evaluation fixtures. Provide a safe empty-library response. If a required lookup fails, report it and block the dependent draft. Preserve unrelated read-only functions. Exit after synthetic parity tests and a new-topic test with no source change.

## Phase 4 · Knowledge administration

Add “Kiến thức AI” in administrator navigation. Show name, topic, status, revision and last update. Support create, search, edit, diff, preview of provider-visible excerpts, publish, disable, archive and restore with explicit confirmation. Render text safely. Warn that approved excerpts can reach the AI provider. Preview locally without a model call. Verify mobile and desktop, direct route authorization and stale edits. Exit when a second browser sees only the published revision.

## Phase 5 · Staging qualification

Use synthetic records only. Compare baseline and candidate on the same cases, including multi-turn and multi-room inputs, missing data, ambiguous readings, unsupported actions and duplicate invoices. Run negative tests for unauthorized requests, malicious document instructions, stale drafts and environment crossover. Test invite-only trial access and separate sessions. Verify no private text in browser payloads, history metadata, logs, build output or Git changes. Inspect storage, latency and call counts. Use mocks first. Optional live smoke tests require confirmed free quota and synthetic data. Report observed results separately. Exit per quickstart.md.

## Phase 6 · Controlled cutover

The private release workflow stops when database files change. Prepare a reviewed schema-aware release and explicit baseline handoff before merging schema changes. Preserve the automatic guard for future releases. Obtain owner approval for production migration and release. Verify backups, apply additive schema, import privately, reconcile, then activate the approved set in a transaction. Verify metadata, access controls and health without writing ledger records. Watch the next backup and restore a copy in isolation.

Remove runtime reliance on embedded business content after verification, keeping fictional fixtures and generic setup instructions in CE. Scan current tree and candidate commits. Previously published history remains accessible. Verify the next ordinary deployment can proceed. Roll back by selecting the previous published revision or restoring the previous compatible app and disabling knowledge reads. Retain the new tables and original input until recovery is verified.

## Cost and constitution checks

Use existing hosting, PostgreSQL and deployment pipelines. No paid runners, upgrades, new services, background polling, embedding calls or mandatory extra LLM round trips. Check remaining database, backup, build, runner and provider allowances before each hosted step. If hard limits or zero-spend conditions cannot be verified, pause that step and continue offline. Stop on quota exhaustion. Measure before and after. Preserve the domain calculation boundary, server authorization, human confirmation, encrypted private inputs and visible errors.
