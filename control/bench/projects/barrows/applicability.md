# Barrows coverage review

The [suite](suite.json) lists each case and its required observations. The [scenario definitions](../../../../docs/agents/fleet-desk-bench-suite.md) apply to each reachable segment. Wired means at least one fixture has a trigger and an effect check. Open marks additional work before the complete activity gate. A blank cell in the manifest remains pending while that work is open. Exclusions and their reasons are in the manifest. [Results](recovery.md) distinguish wired checks from observed passes.

| Cohort | Cases | Wired | Open | Excluded |
| --- | ---: | --- | --- | --- |
| `prepare` | 22 | I01, I02, A01, R01, R02, C01 | H01, H02, N01, N02, T01, D01, S01, V01 | Q01 |
| `crypts` | 2 | C01 | N01, N02, T01, I01, I02, D01, A01, R01, R02, S01 | H01, H02, Q01, V01 |
| `tunnels` | 3 | N02, A01, C01 | N01, T01, I01, I02, D01, R01, R02, S01 | H01, H02, Q01, V01 |
| `bank` | 2 | N02, A01 | N01, T01, I01, I02, R01, R02, C01, S01 | H01, H02, D01, Q01, V01 |
| `prepare--crypts` | 2 | N02, A01 | H01, H02, N01, T01, I01, I02, D01, R02, C01, S01 | R01, Q01, V01 |
| `crypts--tunnels` | 1 | — | N01, N02, T01, I01, I02, D01, A01, R02, C01, S01 | H01, H02, R01, Q01, V01 |
| `tunnels--bank` | 1 | — | N01, N02, T01, I01, I02, D01, A01, R02, C01, S01 | H01, H02, R01, Q01, V01 |
| `bank--prepare` | 1 | — | N01, N02, T01, I01, I02, A01, R02, C01, S01 | H01, H02, D01, R01, Q01, V01 |
| `end-to-end` | 1 | — | I01, S01 | H01, H02, N01, N02, T01, I02, D01, A01, R01, R02, C01, Q01, V01 |

## Remaining work

The [task](../../../tasks/barrows.ts) starts at the first needed step and may resupply before returning to the same crypt. Test the remaining scenarios at the nearest reachable checkpoint.

- **H01 and H02** cover a prior task leaving a menu, inventory, in-flight action or delayed result. Exercise a real task switch at launch.
- **N01 and N02** cover wrong-side entries and failed movement. The boat and tunnel tests cover only the observed crossings.
- **T01** requires a competing actor or removed target. Hiding a ground item in the observation tests a source change and leaves real contention open.
- **I01 and I02** cover capacity and supply sources. Further cases include a full bank, law rune loss, acquiring food, brewing from raw ingredients, missing skills and re-equipping without preferred gear in storage. Keep a separate case for a new source at each relevant checkpoint before enabling its I02 entry.
- **D01** covers delayed or changed dialogues and puzzle interfaces.
- **A01, R01 and R02** cover failed actions, late committed effects and stale state. Include chest and bank interruptions where the reward cannot be attributed from inventory alone.
- **C01** still needs a death during reward banking, empty-stock replacement paths and downstream pairs. The [tests](../../../tasks/barrows/recovery.test.ts) check some of these conditions with mocks.
- **S01** requires interruption around deposits, exact finish behavior and a second cycle from a completed account. **V01** needs a pinned-worker launch with missing and present assets.

Quest completion and its journal reward belong to the [prerequisite project](../priest-in-peril/suite.json). The [activity checks](../../../../docs/agents/lockstep.md#choose-the-clock) require a fresh full native campaign for release qualification.
