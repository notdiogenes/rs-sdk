# Merlin’s Crystal · Completed-account rerun

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#completion-and-rerun) · [Run JSON](../rerun-complete-runs.json) · [Reports by test](../test-reports/README.md)

Start the normal quest controller beside King Arthur at `(2764, 3515, 0)` on an already completed save. The save has journal stage 7, six quest points, and Holy Grail at `not-started`. King Arthur can offer Holy Grail after Merlin’s Crystal, so the completed controller exits from the journal without contacting him. [Completed seed](https://github.com/notdiogenes/rs-sdk/blob/1fe009113f4f70020038e3927a39473f63f50571/control/bench/projects/merlins-crystal/suite.json#L1955) · [King Arthur’s next-quest dialogue](https://github.com/notdiogenes/rs-sdk/blob/1fe009113f4f70020038e3927a39473f63f50571/server/content/scripts/areas/area_camelot/scripts/king_arthur.rs2#L40-L72) · [Completed-account rerun guidance](https://github.com/notdiogenes/rs-sdk/blob/1fe009113f4f70020038e3927a39473f63f50571/docs/agents/quest-development.md#L18)

## Gate result

**10/10 fresh passes, zero failures, zero expected blocks.** Every controller exited with code 0 and zero SDK actions. Each restarted world loaded the same tile, inventory, equipment, six quest points, and quest flags. Candidate `4c50679` and campaign seed `117620820619096`. Elapsed times include startup and reload (14.792–18.149 seconds). [Retained-state assertions](https://github.com/notdiogenes/rs-sdk/blob/4c506791f8c115203fa088046cb05e20aee4525b/control/bench/projects/merlins-crystal/adapter.py#L1173) · [Reload assertions](https://github.com/notdiogenes/rs-sdk/blob/4c506791f8c115203fa088046cb05e20aee4525b/control/bench/projects/merlins-crystal/adapter.py#L3235) · [Run JSON](../rerun-complete-runs.json)

## Tests and results

### Clean · Start from the completed journal

Seed the completed journal with King Arthur nearby and run the normal entry. This tests that the controller uses the completed state as its terminal condition. [Completed-account handoff](https://github.com/notdiogenes/rs-sdk/blob/4c506791f8c115203fa088046cb05e20aee4525b/control/tasks/quests/merlins-crystal.ts#L1729) · [King Arthur’s next-quest dialogue](https://github.com/notdiogenes/rs-sdk/blob/1fe009113f4f70020038e3927a39473f63f50571/server/content/scripts/areas/area_camelot/scripts/king_arthur.rs2#L40-L72)

**Passed.** The completed journal was available at tick 8. The handoff at tick 9 preceded a clean exit with the original backpack and equipment. Reloaded at `(2764, 3515, 0)` with six quest points and Holy Grail at `not-started`. [17.701 s · seed 102505071067146](../rerun-complete-runs.json#L531)

### R02 · Delay the completed journal and the next fresh tick

Temporarily omit the Merlin’s Crystal journal entry from otherwise live snapshots and then hold the next fresh state update. These cuts model delayed completion data at startup and a delayed confirmation tick. The controller should wait for both releases before handing off, with zero actions. [Timing preload](https://github.com/notdiogenes/rs-sdk/blob/4c506791f8c115203fa088046cb05e20aee4525b/control/bench/projects/merlins-crystal/completed-rerun.ts#L33) · [Retained-state assertions](https://github.com/notdiogenes/rs-sdk/blob/4c506791f8c115203fa088046cb05e20aee4525b/control/bench/projects/merlins-crystal/adapter.py#L1173)

**Passed.** Released the completed journal at tick 10 after holding 3 frames and the fresh tick at 14 after holding 3 frames. The controller handed off at tick 14 with zero SDK actions. Reloaded at `(2764, 3515, 0)` with six quest points and Holy Grail at `not-started`. [18.149 s · seed 200467662347196](../rerun-complete-runs.json#L833)

### Q01 · Restart the world after each completed rerun

Seed the completed reward state independently for each attempt. Run the normal controller to exit, save the account, restart the world, and log in again. Compare the journal, six quest points, saved quest variables, inventory, equipment, and tile to the starting state. [Completed seed](https://github.com/notdiogenes/rs-sdk/blob/1fe009113f4f70020038e3927a39473f63f50571/control/bench/projects/merlins-crystal/suite.json#L1955) · [Reload assertions](https://github.com/notdiogenes/rs-sdk/blob/4c506791f8c115203fa088046cb05e20aee4525b/control/bench/projects/merlins-crystal/adapter.py#L3235)

| Fixture seed | Handoff tick | Exit | SDK actions | Saved state | Elapsed |
| --- | --- | --- | --- | --- | --- |
| `100772934490458` | 9 | 0 | 0 | Journal 7, six quest points, Holy Grail `not-started` | [17.055 s](../rerun-complete-runs.json#L78) |
| `35807469309605` | 9 | 0 | 0 | Journal 7, six quest points, Holy Grail `not-started` | [17.236 s](../rerun-complete-runs.json#L229) |
| `134526005620250` | 9 | 0 | 0 | Journal 7, six quest points, Holy Grail `not-started` | [17.185 s](../rerun-complete-runs.json#L380) |
| `160874101105284` | 9 | 0 | 0 | Journal 7, six quest points, Holy Grail `not-started` | [17.367 s](../rerun-complete-runs.json#L682) |
| `117819542233346` | 8 | 0 | 0 | Journal 7, six quest points, Holy Grail `not-started` | [15.830 s](../rerun-complete-runs.json#L1041) |
| `24503399025069` | 9 | 0 | 0 | Journal 7, six quest points, Holy Grail `not-started` | [16.410 s](../rerun-complete-runs.json#L1192) |
| `13318437740290` | 7 | 0 | 0 | Journal 7, six quest points, Holy Grail `not-started` | [14.792 s](../rerun-complete-runs.json#L1343) |
| `124965704888783` | 8 | 0 | 0 | Journal 7, six quest points, Holy Grail `not-started` | [15.618 s](../rerun-complete-runs.json#L1494) |

## Earlier runs and verification

| Earlier fixture | Result | Observation | Elapsed | Evidence |
| --- | --- | --- | --- | --- |
| `clean` | Failed | The original controller exited 0 after the completed journal became available. The bench could not record a rerun checkpoint because the terminal handoff was missing. | 10.238 s | [Run record](../rerun-complete-runs.json#L1709) |

The baseline attempt contributed zero fresh gate credit. All 168 quest unit tests and seven bench unit tests passed. Two opt-in bench tests were skipped. The repository check stopped at the root typecheck with the same 21 diagnostics as the prior checkpoint. [Checks and earlier receipts](../rerun-complete-runs.json)
