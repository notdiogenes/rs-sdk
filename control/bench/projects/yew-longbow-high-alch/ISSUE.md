## Agent handoff — start here

Live tracking issue: [#222](https://github.com/notdiogenes/rs-sdk/issues/222).

**Next assignment** Seed a disposable local account at `restock` and observe its handoff. Write its cases and wire them to the adapter for `control/tasks/high-alch-yew-longbows.ts`.

**Goal** Bankstand and High Alchemy strung yew longbows using existing supplies until the combined held and banked stock of either strung bows or Nature runes is empty. No gathering, fletching, shared resolver integration, or travel route.

**Baseline** [main at 01bfe8ddb80c3a38497b177ede11e4c432e636c9](https://github.com/notdiogenes/rs-sdk/commit/01bfe8ddb80c3a38497b177ede11e4c432e636c9).

**Working branch** [script-project/yew-longbow-high-alch](https://github.com/notdiogenes/rs-sdk/tree/script-project/yew-longbow-high-alch); controller and mocked tests at [9cb1afaf7fc8ef03b9948d85f2848dd5ea58f443](https://github.com/notdiogenes/rs-sdk/commit/9cb1afaf7fc8ef03b9948d85f2848dd5ea58f443); no PR. Local mock logic passed; live engine qualification pending.

**Acceptance criteria** Entry: Living disposable account at a usable bank with 99 base melee and Hitpoints, Magic 55+, and existing supplies in bank or inventory. Fire staff equipped or existing Fire runes.

Effect: Read bank plus held counts; withdraw missing Nature/Fire runes and a capacity-limited batch of unnoted strung yew longbows, verify inventory and close bank, or observe verified stock depletion.

Resume: Reinspect actual held and banked quantities; preserve unrelated inventory.

Verify the clean control and all applicable planned cases on matching inputs.

**Local replay** Use Python 3 from the repository root to inspect `restock`. Record the runnable seed and gameplay command after its cases are wired.

```sh
python3 control/bench/script-project/main.py list control/bench/projects/yew-longbow-high-alch/suite.json
```

**Required checks** Use 99 Attack, 99 Strength, 99 Defence and 99 Hitpoints for every account. Verify these base levels before launch. Keep structured audit logs. Use no scheduled timeout. Prove same-run death and catastrophic loss recovery through the declared handoff without relaunch. Seed verified upstream work and exercise an adjacent pair when the handoff still needs proof. Qualify each representative I02 behavior through the normal controller. Force higher-priority sources unavailable when the case calls for it.

**Update rule** Refresh the handoff and status table after every assignment and merge, including interrupted work. Preserve earlier receipts and results in Evidence and history.

## Stage and pair status

**As of** 2026-12-24 (America/New_York).

**Scope** 3 checkpoints · 4 adjacent pairs. Track end-to-end below.

Preload one row for every checkpoint and every declared adjacent pair from the suite before publishing. Keep this table as the current status. Use 🟢 **Qualified**, 🟡 **Planned**, **Ready**, **Running**, or **Needs recheck**, and 🔴 **Failed** or **Blocked**. In **Verified / planned**, count current cases with a verified outcome, including any expected safe blocks. Name outstanding failures or prerequisites in the status or report. Use a dash when a current total is unavailable. Keep exploratory and historical receipts in Evidence and history.

| Checkpoint or pair | Status | Required handoff or blocker | Verified / planned | Report |
| --- | --- | --- | --- | --- |
| `restock` | 🟡 Planned | Read bank plus held counts; withdraw missing Nature/Fire runes and a capacity-limited batch of unnoted strung yew longbows, verify inventory and close bank, or observe verified stock depletion. | — | — |
| `cast` | 🟡 Planned | Observe one strung bow and one Nature rune consumed, coins and Magic XP increased; repeat while supplies remain. | — | — |
| `finish` | 🟡 Planned | Complete only when combined bank and inventory bows or Nature runes are zero; bank closed. | — | — |
| `restock--cast` | 🟡 Planned | Verify both handoffs. Observe one strung bow and one Nature rune consumed, coins and Magic XP increased; repeat while supplies remain. | — | — |
| `restock--finish` | 🟡 Planned | Verify both handoffs. Complete only when combined bank and inventory bows or Nature runes are zero; bank closed. | — | — |
| `cast--cast` | 🟡 Planned | Verify both handoffs. Observe one strung bow and one Nature rune consumed, coins and Magic XP increased; repeat while supplies remain. | — | — |
| `cast--restock` | 🟡 Planned | Verify both handoffs. Read bank plus held counts; withdraw missing Nature/Fire runes and a capacity-limited batch of unnoted strung yew longbows, verify inventory and close bank, or observe verified stock depletion. | — | — |

Seed a standalone stage at its own legal entry. For a pair, [verify both parents on their current inputs](https://github.com/notdiogenes/rs-sdk/blob/main/docs/agents/scoped-validation.md#decide-what-to-rerun), seed the first stage, and verify both handoffs in one controller invocation. Use each pair row to describe what must carry through the transition.

## Open test tasks and fallback gaps

List the next tasks and unresolved cases. Use one case per observable condition. State what gameplay showed, the seeded starting state, the exact trigger or fault order, and what must pass live and after reload. Link the runnable suite case and its receipt. Give additional seeds a specific timing, combat, contention, or recovery purpose. [Write test tasks from gameplay](https://github.com/notdiogenes/rs-sdk/blob/main/docs/agents/script-project.md#write-checkpoint-test-tasks-from-gameplay)

| Checkpoint and case | Starting state and trigger | Required outcome and reload proof | Status or evidence |
| --- | --- | --- | --- |
| Restock — bank-only bows, Nature runes, Fire runes | Start near bank; seed each missing required carried item in bank | Observe verified withdrawal, bank closed and saved inventory; no unrelated inventory change | Planned: adapter not wired |

Link one ranked [item source index](https://github.com/notdiogenes/rs-sdk/blob/main/docs/agents/script-project.md#specify-and-test-item-fallbacks). Give each open supply case a stable source ID, consuming checkpoint, required quantity, forced condition and expected handoff. Select one representative route for each distinct travel, acquisition or recovery behavior. Record candidates and why they are excluded or deferred. Test switching sources once when the controller has an alternate-source branch.

| Source or behavior | Offline screen | Pickup evidence | Normal controller route |
| --- | --- | --- | --- |
| Existing bank stock | No travel: bank proximity is the legal seed; cast costs from native source and exact item IDs below. | — | Three bank withdrawal cases pending live wiring. No gathering or shared resolver per requested scope. |

Keep full source eligibility and dependencies in the index. Mark shared helpers **reuse**, **extend**, or **new** and link their implementations and regressions.

<details>
<summary>Item source index</summary>

| Item and ID | Source ID | Shared resolver and eligibility | Checkpoints, ranks and case selection |
| --- | --- | --- | --- |
| Strung yew longbow (`855`) | `bank-stock` | Local bank loop (no shared resolver for this prototype) · Banked unnoted #855 | `restock` (1) · representative `withdraw-855` |
| Nature rune (`561`) | `bank-stock` | Local bank loop (no shared resolver for this prototype) · Banked Nature runes | `restock` (1) · representative `withdraw-561` |
| Fire rune (`554`) | `bank-stock` | Local bank loop (no shared resolver for this prototype) · Banked Fire runes | `restock` (1) · representative `withdraw-554` |
| Staff of fire (or other supported fire-providing staff) (`1387`) | `equipped` | Existing equipped item only · Staff already equipped | `cast` (1) · candidate |

</details>

## Release status

| Check | Status | Evidence |
| --- | --- | --- |
| Exploratory gameplay | 🟡 Planned | — |
| Local suite qualification | 🟡 Planned | See Stage and pair status |
| End-to-end and completed-account rerun | 🟡 Planned | Full quest start or full activity cycle |
| Deployment | 🟡 Planned | Link the deployed revision |
| Live verification | 🟡 Planned | Link the observed live outcome |

Track a full quest or activity run separately when the release scope or repository owner requires it. Before release sign-off, verify required stage and pair coverage, known failure replays, the item-source gates, same-run recovery, audit evidence, and safe completion and rerun. Record user-directed release work separately.

## Evidence and history

Link the pinned suite, controller, game sources, setup, and prior engineering work. Keep history and exploratory results here with their own revision and outcome. Link human-readable stage reports and the underlying test receipts from the current row. A report should say what was tested, what actually happened, and what remains open. Preserve prior receipts when the candidate or inputs change.

- [Published suite](https://github.com/notdiogenes/rs-sdk/blob/9cb1afaf7fc8ef03b9948d85f2848dd5ea58f443/control/bench/projects/yew-longbow-high-alch/suite.json) · [Entrypoint](https://github.com/notdiogenes/rs-sdk/blob/9cb1afaf7fc8ef03b9948d85f2848dd5ea58f443/control/tasks/high-alch-yew-longbows.ts) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/9cb1afaf7fc8ef03b9948d85f2848dd5ea58f443/control/tasks/yew-longbow-alchemy.ts) · [Mock tests](https://github.com/notdiogenes/rs-sdk/blob/9cb1afaf7fc8ef03b9948d85f2848dd5ea58f443/control/tasks/yew-longbow-alchemy.test.ts)
- Controller and five mocked cases implemented. All five passed under Node 24 using a local node:test assertion adapter; Bun and the packed game engine were unavailable, so no gameplay, reload, or Fleet Desk evidence is claimed.
- The prototype requires a reachable bank, Magic 55, and an equipped fire-providing staff or enough existing Fire runes. Fire shortage is a block, not a successful depletion finish.
- Death/catastrophic loss and fixture qualification are pending; a fresh life is reobserved, but travel/reacquisition and Fleet Desk integration are outside this first-pass scope.
- [High Alchemy requirements and rune costs](https://github.com/notdiogenes/rs-sdk/blob/01bfe8ddb80c3a38497b177ede11e4c432e636c9/server/content/scripts/skill_magic/configs/magic_spells.dbrow)
- [Native spell effect and delay](https://github.com/notdiogenes/rs-sdk/blob/01bfe8ddb80c3a38497b177ede11e4c432e636c9/server/content/scripts/skill_magic/scripts/spells/alchemy.rs2)
- [Strung/unstrung bow item IDs](https://github.com/notdiogenes/rs-sdk/blob/01bfe8ddb80c3a38497b177ede11e4c432e636c9/control/fletching-selection.ts)
- [Rune and staff IDs](https://github.com/notdiogenes/rs-sdk/blob/01bfe8ddb80c3a38497b177ede11e4c432e636c9/sdk/navgrid/teleports.ts)
- [High Alchemy component](https://github.com/notdiogenes/rs-sdk/blob/01bfe8ddb80c3a38497b177ede11e4c432e636c9/sdk/spells.ts)
- [Bank actions](https://github.com/notdiogenes/rs-sdk/blob/01bfe8ddb80c3a38497b177ede11e4c432e636c9/sdk/API.md)
- [Standalone runner](https://github.com/notdiogenes/rs-sdk/blob/01bfe8ddb80c3a38497b177ede11e4c432e636c9/sdk/runner.ts)
- [Script project checks](https://github.com/notdiogenes/rs-sdk/blob/01bfe8ddb80c3a38497b177ede11e4c432e636c9/docs/agents/script-project.md)

