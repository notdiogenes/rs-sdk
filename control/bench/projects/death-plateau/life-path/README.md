# Death Plateau repeated Tenzing-stage loss

[Issue #228](https://github.com/notdiogenes/rs-sdk/issues/228) · [Scenario review](../stage-reports/applicability.md) · [Manifest](suite.json)

The fixture enters at path value 1, equipment value 10 and the accepted Harold purse (`316 = 51200`). The normal controller carries 10 bread, 10 trout, one iron bar and 3510 coins. Two additional sets of ordinary goods are in storage. No duplicated quest-item seeds are used. The disposable local engine triggers native death twice near Tenzing during the active untreated path stage before boots are issued. The controller is not informed of the intervention. The stage boundary observes each actual supply kit and the eventual scouting handoff. Require exact kit on all three distinct lives, both interruptions and fresh journal re-entry, one spiked-boots exchange, one map, no point, an empty replacement bank and identical inventory after save/reload.

The [engine loss helper](../../../dt_realtime_loss.mjs) runs the native game death procedure. Start with a targeted lockstep diagnostic (no aggregate fresh credit), because the first question is the actual persisted state and in-process recovery rather than wall-clock pacing. A native 400 ms replay is separately justified if the precise interrupted dialogue or asynchronous life transition behaves differently.

```sh
python3 -B control/bench/script-project/main.py run \
  control/bench/projects/death-plateau/life-path/suite.json path /path/to/new/private/output \
  --candidate "$PWD" --engine "$PWD" --lockstep --seed 228 --case bank-kit-death-twice
```

The [fixture checks](../../../test_death_plateau_life_path.py) pass on the declared seed and synthetic assertion controls. **Actual game run pending.** This supplements but does not qualify the main path cohort, an adjacent pair, or empty-bank or partial-loss variants.
