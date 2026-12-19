## Agent handoff — start here

**Next assignment** Probe `cast` on a disposable local account. Verify furnace support, required unlocks and yield before implementing the controller. Record rejection text if unavailable.

**Goal** Bank the requested steel bars or cannonballs at Falador East Bank. For cannonballs, use available steel or smelt it first.

**Baseline** [main](https://github.com/notdiogenes/rs-sdk/tree/main) at [c88ff483e3ec10bf89c311744a6bc93e8dc7e013](https://github.com/notdiogenes/rs-sdk/commit/c88ff483e3ec10bf89c311744a6bc93e8dc7e013).

**Working branch** [bench/falador-steel-cannonballs](https://github.com/notdiogenes/rs-sdk/tree/bench/falador-steel-cannonballs) · [07c5fae1a8abc86c915b9d8fde317d714278cf98](https://github.com/notdiogenes/rs-sdk/commit/07c5fae1a8abc86c915b9d8fde317d714278cf98) · inspection only, no gameplay or PR.

**Acceptance criteria** Start at Falador furnace 2781 with one steel bar and an ammo mould on an eligible account. Record the interaction and tick, verify bar consumption, cannonball gain and mould retention, then reload and check counts without repeating the action.

**Local replay** From the branch root at the linked revision, use Python 3 to inspect the unwired suite. Expect cast, cast--cast and cast--deposit among the listed cohorts.

```sh
python3 control/bench/script-project/main.py list control/bench/projects/falador-steel-cannonballs/suite.json
```

**Required checks** Follow the [bench gates](https://github.com/notdiogenes/rs-sdk/blob/c88ff483e3ec10bf89c311744a6bc93e8dc7e013/docs/agents/fleet-desk-bench-suite.md). Keep structured audit logs. Use no scheduled timeout. Prove same-run death and catastrophic loss recovery through the declared handoff without relaunch. Seed verified upstream work and exercise an adjacent pair when the handoff still needs proof. Qualify each representative I02 behavior through the normal controller. Force higher-priority sources unavailable when the case calls for it.

**Update rule** Refresh the handoff and status table after every assignment and merge, including interrupted work. Preserve earlier receipts and results in Evidence and history.

## Stage and pair status

**As of** 2026-12-18 ET

**Scope** 5 checkpoints · 10 adjacent pairs. Track end-to-end below.


| Checkpoint or pair | Status | Required handoff or blocker | Verified / planned | Report |
| --- | --- | --- | --- | --- |
| `load` | 🟡 Planned | Reconcile bank and bag, withdraw a complete ore batch or steel and mould, or confirm target met | — | — |
| `steel` | 🟡 Planned | Record ore consumed and steel bar 2353 gained | — | — |
| `cast` | 🟡 Planned | Observe steel consumed, cannonball 2 gained and mould retained | — | — |
| `deposit` | 🟡 Planned | Verify deposit against bank and inventory deltas | — | — |
| `finish` | 🟡 Planned | Confirm banked target and stop withdrawals | — | — |
| `load--steel` | 🟡 Planned | Verify both handoffs. Record ore consumed and steel bar 2353 gained | — | — |
| `load--cast` | 🟡 Planned | Verify both handoffs. Observe steel consumed, cannonball 2 gained and mould retained | — | — |
| `load--finish` | 🟡 Planned | Verify both handoffs. Confirm banked target and stop withdrawals | — | — |
| `steel--steel` | 🟡 Planned | Verify both handoffs. Record ore consumed and steel bar 2353 gained | — | — |
| `steel--cast` | 🟡 Planned | Verify both handoffs. Observe steel consumed, cannonball 2 gained and mould retained | — | — |
| `steel--deposit` | 🟡 Planned | Verify both handoffs. Verify deposit against bank and inventory deltas | — | — |
| `cast--cast` | 🟡 Planned | Verify both handoffs. Observe steel consumed, cannonball 2 gained and mould retained | — | — |
| `cast--deposit` | 🟡 Planned | Verify both handoffs. Verify deposit against bank and inventory deltas | — | — |
| `deposit--load` | 🟡 Planned | Verify both handoffs. Reconcile bank and bag, withdraw a complete ore batch or steel and mould, or confirm target met | — | — |
| `deposit--finish` | 🟡 Planned | Verify both handoffs. Confirm banked target and stop withdrawals | — | — |

Seed a standalone stage at its own legal entry. For a pair, [verify both parents on their current inputs](https://github.com/notdiogenes/rs-sdk/blob/main/docs/agents/scoped-validation.md#decide-what-to-rerun), seed the first stage, and verify both handoffs in one controller invocation. Use each pair row to describe what must carry through the transition.

## Open test tasks and fallback gaps

- Verify the steel recipe, level gates and partial loads. The quantities below are fixture hypotheses.
- Test each product independently, then the direct steel-to-cast transition. Reconcile carried output before withdrawing on restart.
- Extend the shared resolver only after screening sources. Falador west mining needs a pickaxe. Mould and pickaxe replacement outside bank stock remain open. No offline screens, pickup probes or controller runs yet.
- Planned entry point `control/tasks/falador-steel-cannonballs.ts`. [Suite](https://github.com/notdiogenes/rs-sdk/blob/07c5fae1a8abc86c915b9d8fde317d714278cf98/control/bench/projects/falador-steel-cannonballs/suite.json) · [Adapter](https://github.com/notdiogenes/rs-sdk/blob/07c5fae1a8abc86c915b9d8fde317d714278cf98/control/bench/projects/falador-steel-cannonballs/adapter.py).

<details>
<summary>Item source index</summary>

| Item and ID | Source ID | Shared resolver and eligibility | Checkpoints, ranks and case selection |
| --- | --- | --- | --- |
| Iron ore (`440`) | `carried` | control/requirements.ts + control/tasks/supply-requirements.ts (planned) · Usable Iron ore | `load` (1) |
| Iron ore (`440`) | `bank` | control/requirements.ts + control/tasks/supply-requirements.ts (planned) · Falador East Bank stock of Iron ore | `load` (2) |
| Iron ore (`440`) | `mine` | control/requirements.ts + control/tasks/supply-requirements.ts (planned) · Falador west, pickaxe and Mining 15 | `load` (3) |
| Coal (`453`) | `carried` | control/requirements.ts + control/tasks/supply-requirements.ts (planned) · Usable Coal | `load` (1) |
| Coal (`453`) | `bank` | control/requirements.ts + control/tasks/supply-requirements.ts (planned) · Falador East Bank stock of Coal | `load` (2) |
| Coal (`453`) | `mine` | control/requirements.ts + control/tasks/supply-requirements.ts (planned) · Falador west, pickaxe and Mining 30 | `load` (3) |
| Steel bar (`2353`) | `carried` | control/requirements.ts + control/tasks/supply-requirements.ts (planned) · Usable Steel bar | `load` (1) |
| Steel bar (`2353`) | `bank` | control/requirements.ts + control/tasks/supply-requirements.ts (planned) · Falador East Bank stock of Steel bar | `load` (2) |
| Steel bar (`2353`) | `smelt` | control/requirements.ts + control/tasks/supply-requirements.ts (planned) · Iron and coal at Falador furnace | `load` (3) |
| Ammo mould (`4`) | `carried` | control/requirements.ts + control/tasks/supply-requirements.ts (planned) · Usable Ammo mould | `load` (1) |
| Ammo mould (`4`) | `bank` | control/requirements.ts + control/tasks/supply-requirements.ts (planned) · Falador East Bank stock of Ammo mould | `load` (2) |
| Bronze pickaxe (`1265`) | `carried` | control/requirements.ts + control/tasks/supply-requirements.ts (planned) · Usable Bronze pickaxe | `load` (1) |
| Bronze pickaxe (`1265`) | `bank` | control/requirements.ts + control/tasks/supply-requirements.ts (planned) · Falador East Bank stock of Bronze pickaxe | `load` (2) |

</details>

## Release status

| Check | Status | Evidence |
| --- | --- | --- |
| Exploratory gameplay | 🟡 Planned | — |
| Local suite qualification | 🟡 Planned | See Stage and pair status |
| End-to-end and completed-account rerun | 🟡 Planned | Verify both product targets and restart |
| Deployment | 🟡 Planned | Outside kickoff scope |
| Live verification | 🟡 Planned | Outside kickoff scope |

Track a full quest or activity run separately when the release scope or repository owner requires it. Before release sign-off, verify required stage and pair coverage, known failure replays, the item-source gates, same-run recovery, audit evidence, and safe completion and rerun. Record user-directed release work separately.

## Evidence and history

2026-12-18 · Initialized [suite](https://github.com/notdiogenes/rs-sdk/blob/07c5fae1a8abc86c915b9d8fde317d714278cf98/control/bench/projects/falador-steel-cannonballs/suite.json) and listed 5 stages, 10 pairs and end-to-end. Gameplay evidence pending.
- [control/tasks/smelt-mithril-falador.ts](https://github.com/notdiogenes/rs-sdk/blob/c88ff483e3ec10bf89c311744a6bc93e8dc7e013/control/tasks/smelt-mithril-falador.ts)
- [control/bank-locations.ts](https://github.com/notdiogenes/rs-sdk/blob/c88ff483e3ec10bf89c311744a6bc93e8dc7e013/control/bank-locations.ts)
- [control/mining-routes.ts](https://github.com/notdiogenes/rs-sdk/blob/c88ff483e3ec10bf89c311744a6bc93e8dc7e013/control/mining-routes.ts)
- [server/content/pack/obj.pack](https://github.com/notdiogenes/rs-sdk/blob/c88ff483e3ec10bf89c311744a6bc93e8dc7e013/server/content/pack/obj.pack)
- [control/dashboard-task-catalog.ts](https://github.com/notdiogenes/rs-sdk/blob/c88ff483e3ec10bf89c311744a6bc93e8dc7e013/control/dashboard-task-catalog.ts)
- [control/dashboard-plan.ts](https://github.com/notdiogenes/rs-sdk/blob/c88ff483e3ec10bf89c311744a6bc93e8dc7e013/control/dashboard-plan.ts)
- [sdk/API.md](https://github.com/notdiogenes/rs-sdk/blob/c88ff483e3ec10bf89c311744a6bc93e8dc7e013/sdk/API.md)
- [control/requirements.ts](https://github.com/notdiogenes/rs-sdk/blob/c88ff483e3ec10bf89c311744a6bc93e8dc7e013/control/requirements.ts)
- [control/tasks/supply-requirements.ts](https://github.com/notdiogenes/rs-sdk/blob/c88ff483e3ec10bf89c311744a6bc93e8dc7e013/control/tasks/supply-requirements.ts)
