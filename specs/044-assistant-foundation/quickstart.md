# Synthetic evaluation

Use npm run check followed by npm run test:browser. The latter starts a
disposable database. It signs in as a synthetic writer, runs the assistant
at 375 and 1280 px, reloads a pending preview, confirms it and removes history.
The application route is /assistant and requires both write permission and
the synthetic deployment checks. Existing demo guests cannot use this page.

## Cases

Try “Tạo hóa đơn phòng 9”, then “12548”, then “nhầm, 12584”. Type “ok” to
check the button is still required. Review an existing bill with P2 or P3.
P1 is vacant. P4 is in its first month. P5 is early. P6 lacks a previous period.
P7 has a recorded index. These fixtures are independent of database rooms.

The rehearsal expires after 15 minutes. Up to 20 threads per account have
40 revisions each. A new thread pauses the old one without extending its
deadline. Old rows are removed on the next successful assistant access
after 720 hours from creation. No scheduled purge runs while the lab is idle.
Manual deletion affects only the selected rehearsal. The retention window
does not cover separate database backups.

## Retrieval

Run npx tsx scripts/assistant-eval.ts. With 40 held-out synthetic questions,
the full catalog included the desired document in 40 cases (2,309 mean JSON
characters). Token overlap ranked it first in 33 and in the first three in 36
(643 characters). Phrase selection ranked it first in 34 and in the first
three in 34 (277 characters). No pinned guides in this comparison. This small
sample measures retrieval only. No claims about model accuracy, cost or latency.
Use workflow checks regardless of retrieval. Reassess embeddings with more
independent questions before adding storage. The app has no remote model call.

## Optional Gemini verification

Only after owner approval, eligibility and free quota checks, use a dedicated
unbilled project and a restricted key in a local shell. Never use a public
environment variable, production secret, real tenant details or a chat export.
Set GEMINI_API_KEY, GEMINI_MODEL and ASSISTANT_SYNTHETIC_ONLY=1 in the process
environment. Run npx tsx scripts/assistant-smoke.ts. This CLI sends up to
three fixed synthetic prompts per invocation and stops on provider errors.
It does not auto-retry, write records, print response bodies or verify billing.
No API key is needed for offline tests. Never enable it in shared CI.

## Rollout

On approval only, apply migration 0015 to the verified synthetic target
before staff use. Recheck public guest isolation and the synthetic writer flow.
No production rollout in Phase 0. A future release requires separate approval
and a review of backup scope, automatic deletion, calendar rules and data policy.
