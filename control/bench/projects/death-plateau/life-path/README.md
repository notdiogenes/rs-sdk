# Death Plateau repeated Tenzing-stage loss

[Issue #228](https://github.com/notdiogenes/rs-sdk/issues/228) · [Scenario review](../stage-reports/applicability.md) · [Manifest](suite.json)

The fixture enters at path value 1, equipment value 10 and the accepted Harold purse (`316 = 51200`). The normal controller carries 10 bread, 10 trout, one iron bar and 3510 coins. Two additional sets of ordinary goods are in storage. No duplicated quest-item seeds are used. The disposable local engine triggers native death twice near Tenzing during the active untreated path stage before boots are issued. The controller is not informed of the intervention. The stage boundary observes each actual supply kit and the eventual scouting handoff. Require exact kit on all three distinct lives, both interruptions and fresh journal re-entry, one spiked-boots exchange, one map, no point, an empty replacement bank and identical inventory after save/reload.

The [engine loss helper](../../../dt_realtime_loss.mjs) runs the native game death procedure. Start with a targeted lockstep diagnostic (no aggregate fresh credit), because the first question is the actual persisted state and in-process recovery rather than wall-clock pacing. A native 400 ms replay is separately justified if the precise interrupted dialogue or asynchronous life transition behaves differently.

```sh
python3 -B control/bench/script-project/main.py run \
  control/bench/projects/death-plateau/life-path/suite.json path /path/to/new/private/output \
  --candidate "$PWD" --engine "$PWD" --lockstep --seed 228 --case bank-kit-death-twice
```

The [fixture checks](../../../test_death_plateau_life_path.py) pass on the declared seed and synthetic assertion controls. The [first gameplay fixture](evidence/228-before/001-bank-kit-death-twice.json) observed two actual deaths at engine ticks 304 and 1029, kits at SDK ticks 9, 732 and 1465, and a single map/scouting handoff at tick 2293. The campaign failed the runner I02 source-tick assertion before a verified save/reload. The corrected adapter also asserts four exact bank withdrawals for each replacement life and supplies the recorded kit tick; three offline tests, including the runner contract, pass. **[Corrected detached replay passed](evidence/228/summary.json)**: actual engine deaths [305, 1041], SDK kits [(9, 1), (744, 2), (1477, 3)], map/scouting at SDK tick 2293, reload tick 6; bank exhausted exactly, journal varps 10/8/51200 and inventory unchanged. Zero fresh qualification credit. This supplements but does not qualify the main path cohort, an adjacent pair, or empty-bank or partial-loss variants.
