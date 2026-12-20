## Agent handoff — start here

**Next assignment** Qualify the prepared loadout, combat and finish checkpoints with their suite cases, including low-food recovery and reload; exploratory clean gameplay and a no-food block have been observed.

**Goal** Prepare at Zanaris Bank, safely defeat assigned otherworldly beings and verify the Slayer assignment is complete.

**Baseline** [main baseline](https://github.com/notdiogenes/rs-sdk/commit/1da227d58654f820a77593d6c594d50bd1a82bab).

**Working branch** `main` with local candidate changes, no PR. Full cohort qualification pending.

**Acceptance criteria** Entry: Fresh out-of-combat Zanaris bank state with gem and banked loadout

Effect: Food and melee equipment prepared with safe HP

Resume: Preserve and reuse equipped gear

Verify the clean control and all applicable planned cases on matching inputs.

**Local replay** Use Python 3 from the repository root to inspect `prepare`. Record the runnable seed and gameplay command after its cases are wired.

```sh
python3 control/bench/script-project/main.py list control/bench/projects/slay-otherworldly-beings/suite.json
SLAYER_OUTPUT=$(mktemp -d "$PWD/.slayer-fight.XXXXXXXX")
rmdir "$SLAYER_OUTPUT"
python3 control/bench/projects/slay-otherworldly-beings/replay.py "$SLAYER_OUTPUT"
```

**Required checks** Keep structured audit logs. Use no scheduled timeout. Prove same-run death and catastrophic loss recovery through the declared handoff without relaunch. Seed verified upstream work and exercise an adjacent pair when the handoff still needs proof. Qualify each representative I02 behavior through the normal controller. Force higher-priority sources unavailable when the case calls for it.

**Update rule** Refresh the handoff and status table after every assignment and merge, including interrupted work. Preserve earlier receipts and results in Evidence and history.

## Stage and pair status

**As of** 2026-12-19 US Eastern.

**Scope** 3 checkpoints · 3 adjacent pairs. Track end-to-end below.

Preload one row for every checkpoint and every declared adjacent pair from the suite before publishing. Keep this table as the current status. Use 🟢 **Qualified**, 🟡 **Planned**, **Ready**, **Running**, or **Needs recheck**, and 🔴 **Failed** or **Blocked**. In **Verified / planned**, count current cases with a verified outcome, including any expected safe blocks. Name outstanding failures or prerequisites in the status or report. Use a dash when a current total is unavailable. Keep exploratory and historical receipts in Evidence and history.

| Checkpoint or pair | Status | Required handoff or blocker | Verified / planned | Report |
| --- | --- | --- | --- | --- |
| `prepare` | 🟡 Planned | Food and melee equipment prepared with safe HP | — | — |
| `fight` | 🟡 Planned | At least one credited kill verified by gem | — | — |
| `finish` | 🟡 Planned | Gem reports no remaining task and player returns to bank | — | — |
| `prepare--fight` | 🟡 Planned | Verify both handoffs. At least one credited kill verified by gem | — | — |
| `fight--fight` | 🟡 Planned | Verify both handoffs. At least one credited kill verified by gem | — | — |
| `fight--finish` | 🟡 Planned | Verify both handoffs. Gem reports no remaining task and player returns to bank | — | — |

Seed a standalone stage at its own legal entry. For a pair, [verify both parents on their current inputs](https://github.com/notdiogenes/rs-sdk/blob/main/docs/agents/scoped-validation.md#decide-what-to-rerun), seed the first stage, and verify both handoffs in one controller invocation. Use each pair row to describe what must carry through the transition.

## Open test tasks and fallback gaps

List the next tasks and unresolved cases. Use one case per observable condition. State what gameplay showed, the seeded starting state, the exact trigger or fault order, and what must pass live and after reload. Link the runnable suite case and its receipt. Give additional seeds a specific timing, combat, contention, or recovery purpose. [Write test tasks from gameplay](https://github.com/notdiogenes/rs-sdk/blob/main/docs/agents/script-project.md#write-checkpoint-test-tasks-from-gameplay)

| Checkpoint and case | Starting state and trigger | Required outcome and reload proof | Status or evidence |
| --- | --- | --- | --- |
| | | | |

Link one ranked [item source index](https://github.com/notdiogenes/rs-sdk/blob/main/docs/agents/script-project.md#specify-and-test-item-fallbacks). Give each open supply case a stable source ID, consuming checkpoint, required quantity, forced condition and expected handoff. Select one representative route for each distinct travel, acquisition or recovery behavior. Record candidates and why they are excluded or deferred. Test switching sources once when the controller has an alternate-source branch.

| Source or behavior | Offline screen | Pickup evidence | Normal controller route |
| --- | --- | --- | --- |
| | Legal stage entry, plane, capabilities and graph result | Optional local teleport or position seed, item ID and inventory delta | Representative case, forced condition, next handoff and reload receipt |

Keep full source eligibility and dependencies in the index. Mark shared helpers **reuse**, **extend**, or **new** and link their implementations and regressions.

<details>
<summary>Item source index</summary>

| Item and ID | Source ID | Shared resolver and eligibility | Checkpoints, ranks and case selection |
| --- | --- | --- | --- |
| Enchanted gem (`4155`) | `backpack` | backpack, bank or Slayer shop; controller requires backpack · Existing gem | `prepare` (1) |
| Enchanted gem (`4155`) | `bank` | backpack, bank or Slayer shop; controller requires backpack · Saved gem and accessible bank | `prepare` (2) |
| Enchanted gem (`4155`) | `slayer-shop` | backpack, bank or Slayer shop; controller requires backpack · Slayer master and coins | `prepare` (3) |
| Shark (`385`) | `bank` | bank stock; alternatives pending · Banked sharks | `prepare` (1) |
| Dragon longsword (`1305`) | `bank` | bank stock; alternatives pending · Banked weapon, Lost City and 60 Attack | `prepare` (1) |
| Rune platebody (`1127`) | `bank` | bank stock; alternatives pending · Banked armour, Dragon Slayer and 40 Defence | `prepare` (1) |
| Rune platelegs (`1079`) | `bank` | bank stock; alternatives pending · Banked armour and 40 Defence | `prepare` (1) |
| Rune kiteshield (`1201`) | `bank` | bank stock; alternatives pending · Banked shield and 40 Defence | `prepare` (1) |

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

- Suite manifest at `control/bench/projects/slay-otherworldly-beings/suite.json`
- server/content/scripts/skill_slayer/scripts/slayer_task.rs2
- control/tasks/quests/dragon-slayer.ts
- control/tasks/quests/quest-combat.ts
- wiki/npcs/otherworldly-being.md

- Local exploratory replay: first kill gained Slayer XP, but combat had not cleared before the gem check. The controller was changed to wait for combat to clear while watching health; a second local exploratory replay completed both kills, observed the count change 2 → 1 → 0, and returned to the bank at 99 HP. Full safety, fallback and reload qualification remains pending.

- Exploratory no-food local replay: started at Zanaris Bank with the required gear available but no banked sharks. The controller reported the shortage at the bank, out of combat at 99 HP, before any attack. Full coverage and alternate sources remain pending.
