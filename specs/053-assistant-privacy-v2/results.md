# Privacy V2 evaluation

Synthetic data, Gemini 3.5 Flash-Lite. The test
compares end-to-end modes. Disabled uses plain input, V1 uses mentions and
explicit masking, and V2 also uses the period and reading fields. Differences
therefore include input representation. These are single trials.

## Paired cases

Cases 1–54 were attempted in all three modes, with 56 expected turns per mode.
A scenario passes if every required turn succeeds. A missing response counts
against completion. A correct invoice link qualifies as retrieval, while tool
choice is scored separately. For dates with no bill the expected response is
an empty filtered result. Manual review used the meter history, including
both indices. A vacant room correctly blocked a draft.

| Mode     | Passed cases | Successful turns | Usable responses | Expected tool among responses | Median response time |
| -------- | -----------: | ---------------: | ---------------: | ----------------------------: | -------------------: |
| Disabled |        47/54 |            49/56 |            54/56 |                         40/54 |               1.29 s |
| V1       |        50/54 |            52/56 |            54/56 |                         53/54 |               1.92 s |
| V2       |        46/54 |            48/56 |            48/56 |                         46/48 |               2.19 s |

Timing covers submission through UI completion for returned responses,
including automatic retries. Tool scoring checks for the expected activity
or a clarification without a call. It does not prove exact argument fidelity.
Six V2 turns and one V1 turn retried automatically. The hosted interface
does not report provider token counts, raw provider envelopes or server logs.
Local projection and transport tests inspect synthetic outgoing payloads.
Live leakage and hallucination rates remain unmeasured.
