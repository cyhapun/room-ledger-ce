# Tasks and traceability

## Preparation

- [x] P01 Review current registry, projection, history and response paths.
- [x] P02 Record the proposed scope, design, test matrix and approval gates.
- [ ] P03 Obtain owner review before implementation.

## Implementation after approval

- [ ] T01 Reproduce identity, list replacement and response failures independently with stubbed turns. R1, R3, R6. C01, C06, C09.
- [ ] T02 Unify authorized identities in mentions, state, lookup and analytics. R1, R7. C01–C04, C15.
- [ ] T03 Verify encrypted snapshot compatibility and fail closed on stale context. R7, R8. C02–C05, C16–C17.
- [ ] T04 Reconcile scoped invoice results and render consistent facts and cards. R3, R4. C06–C09.
- [ ] T05 Preserve target context and use billing service outputs for usage and cost. R2, R5. C10–C12.
- [ ] T06 Bind confirmation to actual draft state and test concurrent writes. R6. C09, C13–C14.
- [ ] T07 Check privacy modes, guest isolation, rollback and responsive UI. R1–R8. C01–C18.
- [ ] T08 Run local checks and review publication safety. Request Staging approval before publishing the candidate.
- [ ] T09 Run approved Staging checks and report results. Wait for release authorization.

## Analysis

T01 precedes fixes. T02 and T03 precede multi-target work. T04 and T05
feed T06. T07–T09 are release gates. All eight requirements map to tests.
A consistent token alone cannot guarantee correct generated claims, so
invoice evidence and draft confirmation remain independently testable.
