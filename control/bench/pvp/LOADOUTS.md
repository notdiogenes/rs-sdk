# Melee loadouts and maximum safety

[Issue 235](https://github.com/notdiogenes/rs-sdk/issues/235) · [Frozen policies](league-model.json) · [Paired results](league-report.json)

## Held-out results

Local 2026-12-27. The selected candidate includes the random-gear fallback
at safety 100. Each row per kit uses 32 fresh seeds (840001–840032), six
opponents and both seats, or 384 fights per policy. All kits together give
1,152 per policy per setting. A boundary exit with both alive scores two
survivals and no win. Only a surviving knockout winner earns a win.

| Safety | Kit | Script wins | Candidate wins | Script survived | Candidate survived |
| --- | --- | ---: | ---: | ---: | ---: |
| 0 | all | 419 (36.37%) | 413 (35.85%) | 723 (62.76%) | 858 (74.48%) |
| 0 | low | 142 (36.98%) | 139 (36.20%) | 239 (62.24%) | 253 (65.89%) |
| 0 | bis | 146 (38.02%) | 142 (36.98%) | 246 (64.06%) | 290 (75.52%) |
| 0 | random | 131 (34.11%) | 132 (34.38%) | 238 (61.98%) | 315 (82.03%) |
| 50 | all | 378 (32.81%) | 397 (34.46%) | 1089 (94.53%) | 1132 (98.26%) |
| 50 | low | 119 (30.99%) | 128 (33.33%) | 370 (96.35%) | 373 (97.14%) |
| 50 | bis | 137 (35.68%) | 156 (40.62%) | 352 (91.67%) | 375 (97.66%) |
| 50 | random | 122 (31.77%) | 113 (29.43%) | 367 (95.57%) | 384 (100.00%) |
| 100 | all | 298 (25.87%) | 252 (21.88%) | 1149 (99.74%) | 1152 (100.00%) |
| 100 | low | 91 (23.70%) | 62 (16.15%) | 384 (100.00%) | 384 (100.00%) |
| 100 | bis | 110 (28.65%) | 110 (28.65%) | 381 (99.22%) | 384 (100.00%) |
| 100 | random | 97 (25.26%) | 80 (20.83%) | 384 (100.00%) | 384 (100.00%) |

Paired candidate minus script in percentage points. The 95% bootstrap
intervals resample whole seeds 5,000 times, retaining all kits, opponents
and seats together.

| Safety | Win difference (interval) | Survival difference (interval) |
| --- | ---: | ---: |
| 0 | -0.52 (-3.65 to +2.69) | +11.72 (+6.86 to +16.58) |
| 50 | +1.65 (-1.74 to +4.95) | +3.73 (+2.00 to +5.64) |
| 100 | -3.99 (-7.12 to -0.95) | +0.26 (+0.00 to +0.52) |

Keep this candidate offline. At 50 the estimated win increase is uncertain.
At 100 the BIS candidate matched the script's wins and prevented three
deaths. Low and random lost 29 and 17 wins respectively at equal survival.
Zero observed deaths applies only to these samples.

On the original 768 unarmoured rune matchups the previous maximum-safety
policy again won 289 and survived 759. The frozen random fallback won 110
and survived 768, including all nine prior deaths. The corresponding script
won 208 and survived 768. These regression seeds did not select the model.

## Checks and throughput

Both Lite worlds matched the direct policy inputs, actions, terminal state
and outcomes. The probe seeds 801–803 produced 163, 167 and 43 frames.
Selected maximum-safety replays 811–813 produced 218, 231 and 170 frames.
These are six examples, not exhaustive coverage of the random item pool.

The initial held-out run stopped two workers at 600 ticks. Reran the
unchanged panel with a 3,000-tick failure limit for equipped fights.
Seed 840004 produced a 683-tick exit and a 622-tick KO. Seed 840032
produced a 632-tick KO. The other four workers reproduced 4,608 records
exactly except for timing. No unfinished round earns credit.

Six local workers, including startup, reset, logging and teardown.
Simulations exclude Python fitting and reporting. Some batches overlapped
Lite checks. These are observed rates, not guaranteed minimums.

| Batch | Fights | Ticks | Seconds | Ticks/s |
| --- | ---: | ---: | ---: | ---: |
| Varied | 3,780 | 780,491 | 48.803 | 15,993 |
| Self-play | 2,520 | 521,135 | 35.732 | 14,584 |
| Validation | 3,024 | 606,918 | 43.969 | 13,803 |
| Old regression | 2,304 | 219,769 | 17.591 | 12,493 |
| Held out | 6,912 | 1,453,388 | 89.028 | 16,325 |

## Manual arena milestone

The next proposed integration is a private, real-time melee match on a VPS.
The current [benchmark](fight.mjs) drives two Lite clients behind a tick
barrier on loopback. Keep that path for reproducible tests.

1. Start a [normal 400 ms world](../../../docs/agents/quest-development.md#bring-up-a-playable-local-account)
   with two disposable accounts. Leave one seat to the browser.
2. Run the chosen frozen policy on only the bot's Lite session. Use the
   configured human opponent's visible state and normal SDK actions. Check
   real tick pacing and reselect the opponent after a reconnect.
3. Smoke-test a KO, an exit, a disconnect and a clean rematch locally. Reset
   HP, prayer, equipment, food and policy memory between rounds. Package
   the pinned server, browser client and bot launch commands for the VPS.

This milestone can use melee before tribrid work. It has no verified date.
No hosted playtest or production promotion is included here.

## Equipment

[Presets and item pools](loadouts.py) use slot IDs from the game. Low-level
describes the equipment tier. Both characters retain level 99 Attack,
Strength, Defence and Hitpoints, 70 Prayer and two sharks.

| Slot | Low | BIS preset |
| --- | --- | --- |
| Main / switch | Steel scimitar / steel 2h | Abyssal whip / granite maul |
| Head / body / legs | Steel full helm, platebody, platelegs | Dragon med helm, chainbody, platelegs |
| Shield | Steel kiteshield | Dragon square shield |
| Cape / neck | Red cape, strength amulet | Cape of legends, amulet of glory |
| Hands / boots | Empty, leather boots | Klank's gauntlets, rune armoured boots |

BIS is a configurable high-end melee preset. The experiment does not
establish global item optimality. See the [item index](../../../server/content/pack/obj.pack).
Random gear samples ten choices per fighter independently from curated
pools with a separate RNG. Both seats swap the entire kit with the policy.
The opponent can have different equipment. No price or supply cost enters
the reward. The harness seeds quest progress only on disposable gear saves.

## Training

[Local Monte Carlo control](league.py) uses the [mobile controller](MOBILE.md)
with seven openings and five retreat pairs. Each opening sets eating,
prayers, approach and finishing thresholds. At food exhaustion, the policy
branches on whether visible HP shows a lead. The two retreat thresholds
apply above and at or below 25 visible opponent HP respectively. Unknown
opponent HP uses the first threshold.

- Safety 0 chooses between (0, 0) and (17, 6). Safety 50 chooses between
  (17, 6) and (29, 23). Both retain the original weighted win and survival
  reward.
- Safety 100 chooses (43, 43) or (57, 57). Each survival is worth 1,000
  wins, more than the entire batch per decision. Validation rejects any
  death and ranks eligible policies by wins. A fixed fallback eats at 65
  and leaves at 57 after food runs out.

Train each kit separately. Rotate pressure, guard, finisher, rush, tank and
duelist across seeds 810001–810018. The second generation trains against
the three frozen first-generation safety policies on 820001–820012.
Validation uses all six scripted rivals on 830001–830012. Each policy
plays both positions on every assigned matchup. The first generation won
or tied every selected learned slot. Both learned random-gear candidates
at 100 lost one validation fight in 144, so the fallback took that slot.

## Reproduce locally

Follow the [packed engine setup](README.md#reproduce). Use fresh output
directories. The first check exercises shield restoration after two-handed
switches, including Wear and Wield. The final check replays the selected
maximum-safety policies against the duelist in full Lite, arena Lite and
direct mode. Use the model flag without the verify flag to evaluate only.

```sh
set -e
out=$(mktemp -d)
b=control/bench/pvp
export RS_BENCH_LITE_CACHE_DIR="$out/cache"
python3 "$b/league.py" "$out/probes" --verify
python3 "$b/league.py" "$out/study" --jobs 6
cmp "$b/league-model.json" "$out/study/league-model.json"
cmp "$b/league-report.json" "$out/study/league-report.json"
python3 "$b/league.py" "$out/frozen" --verify --model "$b/league-model.json"
python3 -m unittest discover -s "$b"
```
