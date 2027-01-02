# Phase 2 storage verification

Migration 0016 adds the knowledge tables and their constraints. The import preserves exact source text as revision 1 and adds approved edits as separate drafts. It reports counts, rejects invalid reference keys and rolls back the full batch on conflict. Evaluation cases cannot be published. The application does not yet load these tables at runtime.

The approved local source package contains 49 original entries, 18 revised entries covering M1–M8, and copies of the four source files. A round-trip comparison verified all 49 original entries against those files. The package and its separate decryption identity are local and excluded by Git. Keep both available for the later private import.

The CLI exercises imports into disposable PGlite only. Its input is the versioned bundle JSON on standard input. For a fictional bundle, run `node --import tsx scripts/import-assistant-knowledge.ts dry-run < synthetic.json` and repeat with `apply` for an ephemeral import. It neither loads an environment file nor connects to a hosted database.

The integration test imports 49 fictional originals and three fictional revisions, replays the batch, tries invalid targets and references, and proves a conflict does not preserve partial writes. It encrypts a PGlite database snapshot and restores it into a second instance. The restore test compares originals after decryption, checks the active revision and constraints, and tests a wrong key. A restoration using the hosted backup job and provider's PostgreSQL instance is a later Staging check. No hosted data was read or modified.
