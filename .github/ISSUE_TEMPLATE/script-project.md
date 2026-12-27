---
name: Script project
about: Develop a quest or activity script stage by stage
title: "Script project — "
labels: ""
assignees: ""
---

## Agent handoff — start here

**Next assignment** TODO Name one stage and its legal entry state. Start from the closest legal seed. Link any reusable step or pair evidence, then name the next action or transition to observe and where the test can stop.

**Goal** TODO State the supported route or options and the observable finish.

**Baseline** TODO Link the canonical branch and verified full 40-character commit SHA.

**Working branch** TODO Name the branch, tested revision and any open PR.

**Acceptance criteria** TODO Give the live effect, observed handoff into verified work, saved result where required, and any longer scope explicitly requested by the repository owner. Verify the clean control and every applicable case and planned variant on matching inputs.

**Local replay** TODO Give the repository-relative command, clock, prerequisites, fixture or seed and expected result. Verify it from the named checkout. At kickoff, use a working inspection command and explain what still needs wiring.

```sh
# TODO Replace with a working local command.
```

**Required checks** Use 99 Attack, 99 Strength, 99 Defence and 99 Hitpoints for every account. Verify these base levels before launch. Keep structured audit logs. Follow the [development loop](https://github.com/notdiogenes/rs-sdk/blob/main/docs/agents/lockstep.md). Develop quests in lockstep by default. Qualify each quest stage and reachable pair with a fresh, complete, unfiltered `--lockstep --qualify-lockstep` campaign and `gate: lockstep-pass`. Declare scopes and verify both current parents before qualifying a quest pair. Ordinary lockstep simulations and seeded replays earn zero fresh credit. Use targeted 400 ms quest replays only for timing evidence. Activities keep fresh `--realtime` qualification. Use no scheduled timeout. Prove same-run death and catastrophic loss recovery through the declared handoff without relaunch. Seed verified upstream work and exercise an adjacent pair when the handoff still needs proof. Qualify each representative I02 behavior through the normal controller. Force higher-priority sources unavailable when the case calls for it.

**Update rule** Refresh the handoff and status table after every assignment and merge, including interrupted work. Preserve earlier receipts and results in Evidence and history.

## Stage and pair status

**As of** TODO Give the date and time zone of this snapshot.

**Scope** TODO Give the total declared checkpoints and adjacent pairs. Track end-to-end below.

Preload one row for every checkpoint and every declared adjacent pair from the suite before publishing. Keep this table as the current status. Use 🟢 **Qualified**, 🟡 **Planned**, **Ready**, **Running**, or **Needs recheck**, and 🔴 **Failed** or **Blocked**. In **Verified / planned**, count current cases with a verified outcome, including any expected safe blocks. Name outstanding failures or prerequisites in the status or report. Use a dash when a current total is unavailable. Keep exploratory and historical receipts in Evidence and history.

| Checkpoint or pair | Status | Required handoff or blocker | Verified / planned | Report |
| --- | --- | --- | --- | --- |
| Current stage | 🟡 Planned | Replace with all checkpoint and pair rows from the suite | — | — |

Seed a standalone stage at its own legal entry. For a pair, [verify both parents on their current inputs](https://github.com/notdiogenes/rs-sdk/blob/main/docs/agents/scoped-validation.md#decide-what-to-rerun), seed the first stage, and verify both handoffs in one controller invocation. Use each pair row to describe what must carry through the transition.

## Open test tasks and fallback gaps

List the next tasks and unresolved cases. Use one case per observable condition. Reuse the same checks across clocks. Link `coverage.json` and distinguish diagnostic simulations, observed faults, native timing evidence and fresh passes. Record why native timing is required or why lockstep suffices. For required checks link the seeded 400 ms replay and name the timing condition it proved. State what gameplay showed, the seeded starting state, the exact trigger or fault order, and what must pass live and after reload. Link the runnable suite case and its receipt. Give additional seeds a specific timing, combat, contention, or recovery purpose. [Write test tasks from gameplay](https://github.com/notdiogenes/rs-sdk/blob/main/docs/agents/script-project.md#write-checkpoint-test-tasks-from-gameplay)

| Checkpoint and case | Starting state and trigger | Required outcome and reload proof | Status or evidence |
| --- | --- | --- | --- |
| | | | |

Link one ranked [item source index](https://github.com/notdiogenes/rs-sdk/blob/main/docs/agents/script-project.md#specify-and-test-item-fallbacks). Give each open supply case a stable source ID, consuming checkpoint, required quantity, forced condition and expected handoff. Select one representative route for each distinct travel, acquisition or recovery behavior. Group equivalent locations. Record known deferred candidates and stop when supported behaviors are covered. Test switching sources once when the controller has an alternate-source branch.

| Source or behavior | Offline screen | Pickup evidence | Normal controller route |
| --- | --- | --- | --- |
| | Legal stage entry, plane, capabilities and graph result | Optional local teleport or position seed, item ID and inventory delta | Representative case, forced condition, next handoff and reload receipt |

Keep full source eligibility and dependencies in the index. Mark shared helpers **reuse**, **extend**, or **new** and link their implementations and regressions.

<details>
<summary>Item source index</summary>

| Item and ID | Source ID | Shared resolver and eligibility | Checkpoints, ranks and case selection |
| --- | --- | --- | --- |
| Item review pending | — | — | — |

</details>

## Release status

| Check | Status | Evidence |
| --- | --- | --- |
| Exploratory gameplay | 🟡 Planned | Diagnostic lockstep and chaos evidence, zero qualification credit |
| Local suite qualification | 🟡 Planned | See Stage and pair status |
| End-to-end and completed-account rerun | 🟡 Planned | Full quest start or full activity cycle |
| Deployment | 🟡 Planned | Link the deployed revision |
| Live verification | 🟡 Planned | Link the observed live outcome |

For quests, use the exploratory row for the [exploratory bot-test candidate](../../docs/agents/quest-development.md#identify-an-exploratory-bot-test-candidate) milestone and notify the owner when the current local route, same-save rerun and representative checks meet that bar. List the remaining qualification gaps explicitly; no fresh cohort or deployment credit follows from that milestone. Track any required local full route or activity cycle separately. For quests, the user starts the final VPS test on the pinned candidate with an eligible account and untouched journal once local checks pass. Record the user-confirmed result before granting production approval. Before release sign-off, verify required stage and pair coverage, known failure replays, the item-source gates, same-run recovery, audit evidence, and safe completion and rerun. Record user-directed release work separately.

## Evidence and history

Link the pinned suite, controller, game sources, setup, and prior engineering work. Keep history and exploratory results here with their own revision and outcome. Retain historical evidence for its exact audited cases. Combining targeted receipts cannot establish a fresh cohort pass. Link human-readable stage reports and the underlying test receipts from the current row. A report should say what was tested, what actually happened, and what remains open. Preserve prior receipts when the candidate or inputs change.

- Published project and suite TODO
