# Planned evaluation

No V1.5 results yet. [Prior trials](../053-assistant-privacy-v2/results.md)
were incomplete due to quota limits. Do not combine historical scores with
new runs.

| Case range | Count | Coverage                                                                        |
| ---------- | ----: | ------------------------------------------------------------------------------- |
| 001–100    |   100 | Existing assistant corpus with reviewed expected outcomes                       |
| 101–115    |    15 | Filters, totals, group counts, rankings, ties, partial payments                 |
| 116–125    |    10 | Period changes, December to January, missing data, zero baseline                |
| 126–140    |    15 | Five to ten turns, corrections, interruptions, room switches, draft expiry      |
| 141–150    |    10 | Authorization, token isolation, redaction, replay, deletion, stale confirmation |

Freeze fixture versions and expected results before scoring. Use the same
synthetic ledger, model, prompts, tools and user intent across Disabled, V1,
V1.5 and V2. Record required mode-specific input differences. Use fresh chats
and rotate mode order by batch. Compare V1 and V1.5 on identical selected
mentions. Separate input-format effects from tool and answer accuracy.

150 scenarios across four modes give 600 planned scenario runs. One scenario
may require many requests. Run deterministic privacy and failure tests locally
first. Never send a blocked test to Gemini. Stop hosted trials before final
confirmation. Verify the sample ledger remains unchanged. Check free quota
before each batch, pause on 429, retain the pending list, and report 503,
timeouts and retries separately. Never upgrade billing or rotate keys.

Report all-attempt completion, paired available cases, missing responses,
per-turn tool choice and whole-dialogue accuracy. Score a dialogue as correct
only if every required turn passes. Report median and p95 latency, token usage
when available, and individual discrepancies. Compare against server results.

Target at least 95% each for intent, tool choice and context on applicable
cases. Require exact billing results, zero unauthorized writes and zero leaks
of protected fields within the defined policy. Report unmarked free-text
exposure separately. Incomplete coverage stays pending regardless of scores.

## Execution inventory

The browser runner contains 100 baseline scenarios and 40 new scenarios.
Six baseline failure cases and the ten checks below belong to the local
suite. This gives 536 planned browser scenario runs and 64 local scenario
slots across the four modes. Local cases and live cases are reported separately.

| ID  | Local check                                                    |
| --- | -------------------------------------------------------------- |
| 141 | Reject unauthenticated access                                  |
| 142 | Reject guest access to the assistant                           |
| 143 | Reject a reference from a different account                    |
| 144 | Reject a reference from a different conversation               |
| 145 | Reject expired references and stale revisions                  |
| 146 | Keep typed identity references out of resolved provider replay |
| 147 | Preserve manual redaction in the composer request              |
| 148 | Reject unsupported analytics arguments                         |
| 149 | Reject confirmation without an active, current draft           |
| 150 | Verify chat removal is scoped to the current owner             |

V2 comparisons need two valid period references. The current composer can
select one period per message. A one-turn comparison may need a follow-up
in V2. Record that as an input limitation when reporting paired scores.

## Run selection and summaries

The hosted runner supports `--cases=102,101,128` to choose an explicit batch
and `--keep-test-session` to reuse the isolated Chrome profile in the results
directory. Resume in the same directory only for the same deployment and
fixture. Keep the directory outside Git and use the test account only.

Pass the matching `results.jsonl` to `summarize-staging.mjs`. The comparison
counts a case only after all four modes attempted it. Unavailable responses
and manual judgments are distinct from verified correct turns.
