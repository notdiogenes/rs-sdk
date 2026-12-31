# v15 · Stride — shared freeze and walk-under mechanics

[Stride](stride-stable/model.json) keeps the released weights, [combat backbone](ice-pursuit-v13-model.json) and version. This change shares the existing controller’s timing with the loadout resolver. No training ran. The [release comparison](freeze-parity-referee/comparison.json) pins the baseline at [f252d5a](https://github.com/notdiogenes/rs-sdk/commit/f252d5ab6b288a2c863a3bf966d570385578a86f) and records the hashes for both arms.

## Player-visible behavior

Full Combat can request a hold at melee distance when the Arena policy calls for one. Available equipment, runes, spellbook, Magic level and rules determine which spell it can use. Browser combat retains its single-target restriction. The Arena kit can use Ice Barrage. Deathmatch can walk onto a held opponent during cooldown and step back out. Wilderness Escape retains its learned route decisions. Freezing at contact and walking under are conditional. [Controller](../../../server/engine/tools/lockstep/full-combat.ts) · [Arena timing](../../../server/engine/tools/lockstep/ice.ts) · [Loadout resolver](../../../server/engine/tools/lockstep/combat-loadout.ts)

The controller tracks visible hit effects and movement. Protect from Magic halves Standard hold durations. Repeated ice hits during immunity do not restart the clock. In a no-movement duel Standard holds are unavailable and Ancient ice can deal damage without granting a hold. [Impact handling](../../../server/engine/tools/lockstep/ice-effects.ts) · [Standard spells](../../../server/content/scripts/skill_combat/scripts/pvp/pvp_magic.rs2) · [Ancients](../../../server/content/scripts/skill_combat/scripts/pvp/spells/scripts/ancient_magicks.rs2)

## Independent local benchmark

The [Referee](freeze_parity_referee.py) matched openings, equipment, seeds and seats against a fixed original v15 opponent. There were 640 fresh seeds, two seats per seed and 1,280 starts per controller. Intervals are paired 95% bootstrap estimates in percentage points, resampling seeds within each scenario. Deathmatch and Duel use wins. Escape uses safety-50 utility. [Comparison](freeze-parity-referee/comparison.json) · [Baseline starts](freeze-parity-referee/original.json.gz) · [Updated starts](freeze-parity-referee/updated.json.gz)

| Scenario | Starts per controller | Original | Updated | Change in points [95% interval] |
|---|---:|---:|---:|---:|
| Arena Deathmatch | 256 | 126 wins | 126 wins | 0 [0, 0] |
| Arena Escape | 256 | 94.92% | 94.53% | −0.39 [−1.17, 0] |
| Wilderness Deathmatch | 256 | 99 wins | 101 wins | +0.78 [−3.91, +5.47] |
| Wilderness Escape | 256 | 74.61% | 76.95% | +2.34 [−0.39, +5.08] |
| Randomized Duel | 192 | 61 wins | 66 wins | +2.60 [−1.04, +6.77] |
| Water-staff Duel | 64 | 30 wins | 28 wins | −3.13 [−7.81, 0] |

All six intervals include zero. In Wilderness Escape, each arm had 12 logout records without confirmed contact, scored as zero. Verified disengagements rose from 190 to 196 and timeouts fell from seven to six. Arena disengagements fell from 232 to 231 with no timeouts. The Referee recorded no wrong-target orders, premature attacks or browser skulls. [Panel details](freeze-parity-referee/comparison.json)

### Water staff at melee distance

Of 64 Duel starts per controller, starts with any Snare request rose from 44 to 64. Starts with an adjacent Snare request rose from zero to 20. Nine updated starts included a walk-under request and observed overlap with a server-frozen opponent, up from zero. Starts with frozen overlap went from 22 to 103 in Wilderness Deathmatch and 224 to 223 in Arena Deathmatch. The water-staff panel recorded two fewer wins. These results show access to both actions without establishing a win-rate gain. [Action counts and outcomes](freeze-parity-referee/comparison.json)

In seven venue and kit combinations, switching from Protect from Magic to Protect from Melee produced a cast on tick 1, a walk-under on tick 2 after a hit and an exit on tick 5. Sustained melee protection produced the same sequence on ticks 3, 4 and 7. Misses never triggered a walk-under. Against an opponent without protection prayer there was no cast in the first 16 ticks. [Original probes](freeze-parity-referee/original-probes.json) · [Updated probes](freeze-parity-referee/updated-probes.json)

## Verification

From the repository root, run the [engine tests](../../../server/engine/test/stride-freeze.test.ts) and [browser packet tests](../../../server/webclient/src/bot/PvpAssistant.test.ts), then audit the [Referee evidence](freeze_parity_referee.py) and run its [regression tests](test_freeze_parity_referee.py).

```sh
STRIDE_STABLE=1 bun test server/engine/test/stride-freeze.test.ts server/webclient/src/bot/PvpAssistant.test.ts
cd control/bench/pvp
python3 freeze_parity_referee.py
python3 -m unittest test_freeze_parity_referee
```

For a full simulation replay, add `--replay` to the [Referee command](freeze_parity_referee.py) in a checkout containing the baseline Git commit.
