# The Dig Site test reports

| Test | Boundary | Result |
| --- | --- | --- |
| [Clean](clean.md) | Already complete, reward carried | Fresh 400 ms pass |
| [Clean](clean.md#carried-final-item) | Final item already carried | Seeded 400 ms pass |
| [Q01](Q01.md) | Already complete, full pack | Fresh 400 ms pass |
| [Pair](Q01.md#ignition-to-expert-in-one-invocation) | Ignition through expert | Lockstep pass after audit repair |
| [I02](I02.md) | Cleared cave, missing tablet | Lockstep and seeded 400 ms passes |
| [C01](C01.md) | Two interrupted tablet deliveries | Initial audit failed, rerun required |

The [completed cohort](evidence/a32f4c43-completed/summary.json) used candidate `a32f4c438b7277add0d6e84f94baf35aa7e0593b` and tree `7b71b928ee841cdd1824bd68c525970a1b7abd5a`. The published summary omits the private account tag. The [coverage matrix](evidence/a32f4c43-completed/coverage.json) and [compact case receipts](evidence/a32f4c43-completed/proof.json) retain fixture seeds and the evidence used for the decision. The [remaining plan](../suite.json) includes pending checkpoints and pairs.
