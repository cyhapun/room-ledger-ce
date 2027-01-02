# Phase 3 verification

The database-backed path is opt-in with `ASSISTANT_KNOWLEDGE_DB=1`. Existing deployments keep their embedded catalog during the transition. Enabling the database path requires migration 0016 and published content in the target installation. An enabled but empty catalog never falls back to embedded business material. The local encrypted source archive from Phase 2 was left intact.

The model receives a shortlist of up to 12 active IDs with safe display titles and optional summaries. It chooses IDs with `search_guidance`, can search metadata by query, and can still supply a single legacy topic key. Reads consult current published revisions again and add available rules for the current workflow. A result returns complete paragraphs from up to three documents, capped at 4,000 characters. Staff content is the default. Trial sessions can only discover revisions explicitly tagged for trials. Evaluation cases, drafts and disabled versions are excluded.

The server binds knowledge-dependent proposals to the exact revisions read. It checks those revisions under row locks before saving a confirmed draft. A changed or disabled source invalidates the draft and asks for a fresh preview. Full source passages and version bindings are not rendered in the thread state. A model reply can naturally summarize the approved excerpts. If a selected source is missing, the model cannot proceed to dependent preparation using that unresolved result.

Offline tests use migrated PGlite with fictional knowledge and a mock provider. They cover selection in off, V1.5 and V2 modes, scoped excerpts, fallback discovery, changed and disabled revisions, missing topics, excerpt limits, trial restrictions and rejection of an unauthorized write tool after a hostile excerpt. Two mock calls suffice when a matching ID is selected from the initial catalog, matching the existing tool-call baseline. A follow-up discovery adds one round within the existing call limit. The test suite does not establish live provider quality. The existing static offline script is retained as a comparison baseline for Staging.

No hosted database, deployment, provider call, or paid resource was used.
