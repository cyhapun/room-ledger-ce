# Phase 4 verification

The administrator navigation exposes Kiến thức AI. The list supports search and status filtering. Detail pages show the current publication, editable latest version, history, side-by-side content and a local excerpt preview. Markdown is edited and previewed as text. The preview uses the same paragraph and character limit as the retrieval tool. A combined retrieval can provide a shorter excerpt.

Creation and edits append draft revisions. Publication selects the latest reviewed revision. Disabling removes active eligibility. Re-enabling copies the last published content into a new active revision, leaving any later draft in history. Restoring copies the selected historical revision into a new publication and retains the original. Archiving removes active eligibility. Evaluation cases are read-only in the UI and cannot be published by the service or schema. New documents are staff-only.

Migration 0017 records the last publication and backfills already-published rows. Service writes recheck current database role and edit version under transaction locks. Audit events record the actor, operation, document key and revision numbers without recording text. All changes were tested on disposable local PGlite data.

The native Next.js build passed. The dedicated Chrome suite passed at 375 and 1280 pixels. It covered draft creation, publish, editing, stale tabs, disabling, re-enabling, restoring, browsing older text, search filters, and denied access for anonymous and trial sessions. Integration tests additionally cover archive, no title or text in audit metadata, cross-document revision rejection, draft separation, direct service role checks and exact original preservation.

The private local source package still contains 49 originals. No hosted database, deployment or model provider was used.
