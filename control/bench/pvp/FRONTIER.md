# Tribrid v4 · Frontier

[Play in Fleet Desk](ARENA.md) · [Six-opponent tournament](RATINGS.md) · [Guarded hybrid](HYBRID.md) · [Release configuration](arena.py) · [Issue 235](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8156999535)

Frontier combines Tactical's opening, Whip Feint pressure, queued Entangle recovery and a new response to repeated elemental spells. It uses the existing learned policies with new timing rules. There is no new network training in this release. The [arena loader](arena.py) chooses the safety, depth and mode before each round. [Routing](../../../server/engine/tools/lockstep/hybrid.ts) · [Action priority](../../../server/engine/tools/lockstep/tactics.ts)

## Playing against a manual caster

A whip user can select [Fire Wave](../../../server/content/scripts/skill_combat/configs/magic/magic_combat_spells.dbrow#L286-L303) and click the opponent. It costs one blood, seven fire and five air runes. The [cast and hit roll](../../../server/content/scripts/skill_combat/scripts/pvp/pvp_magic.rs2#L51-L60) happen in the same server action. The [damage amount](../../../server/content/scripts/skill_combat/scripts/pvp/pvp_magic.rs2#L154-L189) is decided before the delayed hit. Seeing the animation cannot change that roll. [Protect from Magic](../../../server/content/scripts/skill_combat/scripts/pvp/pvp_combat_damage.rs2#L21-L29) already active at the roll cuts Fire Wave's maximum from 20 to 12. It also halves the [freeze duration](../../../server/content/scripts/skill_combat/scripts/pvp/pvp_magic.rs2#L155-L160).

Frontier watches [visible animation changes](lite-policy.mjs) for two elemental casts within seven ticks. If the opponent holds a whip on the second cue, the bot switches to pressure. It can request magic protection from two ticks after that cue through six ticks after the latest cast. The ordinary prayer rules still apply, including confirmation in escape. One isolated cast does not trigger this override. Sustained darts get a ranged override after 18 consecutive frames. [Timing rules](../../../server/engine/tools/lockstep/timing.ts) · [Action order](../../../server/engine/tools/lockstep/tactics.ts)

### Does the extra prayer help?

After a [960-fight screen](frontier-spells.json), the [preselected response](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8156894302) switched offense and anticipated the next cast. The [independent verification](frontier-verify.json) used 2,048 starts at safety 50 on seeds 92,300,000–92,300,127, with 32 seeds per mode and depth, both seats and two [scripted rivals](../../../server/engine/tools/lockstep/style-offense.ts). The repeated-cast rival requests Fire Wave while in range and supplied, then attacks with the whip. The alternating rival waits nine ticks after observed rune use and attacks between casts. Both keep healing, protection and escape choices. [Schedule and equipment](frontier.py)

| Response to repeated Wave | Escape wins / 128 | Deathmatch wins / 128 | Deathmatch HP/s dealt / taken | Wave rolls protected in deathmatch |
| --- | ---: | ---: | ---: | ---: |
| Guarded | 18 | 115 | 1.80 / 1.01 | 0% |
| Prayer timing (`clock`) | 13 | 97 | 1.38 / 0.94 | 78.6% |
| Pressure only (`counter`) | 35 | 126 | 2.27 / 1.00 | 0% |
| **Frontier (`punish`)** | **26** | **125** | **2.14 / 0.88** | **63.6%** |

Frontier gained 7.81 percentage points of deathmatch wins over Guarded (paired 95% interval +2.34 to +13.28). The advantage came primarily from applying pressure. Relative to pressure alone, magic protection lowered incoming DPS by 0.123 and outgoing DPS by 0.130. The win-rate differences were inconclusive in both modes, −0.78 points in deathmatch (−3.91 to +2.34) and −7.03 in escape (−17.97 to +3.91). Every arm won 20 escape and 105 deathmatch starts against the alternating rival. These are controlled bot fixtures. [Paired comparisons](frontier-verify.json)

## Tick efficiency against the five earlier releases

The [timing pilot](frontier-pilot.json) used 4,608 starts on seeds 92,000,000–92,000,031. The [first confirmation](frontier-confirm.json) compared Guarded with `clock`, before adding the offensive response to manual casting. It used 4,096 starts on 92,100,000–92,100,127. Each arm faced all five earlier releases and three additional fixtures in both seats, at levels 1 and 30. The table covers only the five releases, 640 starts per cell. [Schedule](frontier.py) · [Measures](frontier_report.py)

| Mode | Attack or cast commands per 100 ticks | Attack rolls per 100 ticks | Direct HP/s dealt | Wins |
| --- | ---: | ---: | ---: | ---: |
| Escape | 39.95 → 35.05 | 21.04 → 21.08 | 2.683 → 2.706 | 181 → 184 |
| Deathmatch | 41.24 → 36.85 | 22.06 → 22.06 | 2.907 → 2.905 | 575 → 574 |

The [dispatcher](../../../server/engine/tools/lockstep/timing.ts) suppresses duplicate Flames requests for four recovery frames after seeing two blood runes spent. It also skips adjacent whip reattacks before the next four-tick swing. The dispatcher handles Whip Feint offense after escape, food, prayer and Entangle checks. [Action ordering](../../../server/engine/tools/lockstep/tactics.ts)

Commands fell 12.3% in escape and 10.7% in deathmatch. The paired intervals for the change in wins include zero. Against sustained darts, deathmatch wins rose from 114 to 128 out of 128 and ranged protection coverage rose from 3.3% to 90.9%. Against repeated Wave, the same version lost seven wins and was the reason for testing an offensive switch. [Confirmation](frontier-confirm.json)

The [referee](../../../server/engine/tools/lockstep/combat-audit.ts) counts accuracy rolls, including misses, splashes and separate dagger rolls. Readiness and the opponent's protection at each roll are measured offline. The [playable bot](lite-policy.mjs) receives visible animations, equipment, movement, inventory and combat events. Direct DPS is positive HP damage divided by total simulated time at 0.4 seconds per tick, with poison reported separately. The [paired estimator](hybrid_report.py) draws 5,000 bootstrap samples within starting depth and keeps seats and rivals together.

## Release checks and reproduction

The [six-way rating schedule](RATINGS.md) uses independent seeds. Replaying all 7,680 Frontier matchups with the release response reproduced the earlier timing version's seat, outcome, death flags and tick count in every row. The other 15,360 fights are the same five-opponent records. The [Lite comparison](frontier_replay.py) matched 94, 150, 172 and 195 frames respectively on the four fixed cases.

Use the [local launcher setup](ARENA.md#local-launcher) and [benchmark dependencies](README.md#reproduce). Each new output path must be unused. [Runner](frontier.py) · [Reports](frontier_report.py)

```sh
set -e
cd control/bench/pvp
export OPENBLAS_NUM_THREADS=1
out=$(mktemp -d)
python3 frontier.py "$out" pilot guarded instant repeat paced
python3 frontier.py "$out" timing quiet sustain window
python3 frontier.py "$out" long clock commit
python3 frontier.py "$out" confirm guarded clock --jobs 5
python3 frontier.py "$out" spells guarded clock reserve punish counter --jobs 5
python3 frontier.py "$out" verify guarded clock punish counter --jobs 6
python3 frontier_report.py "$out" --pilot
python3 frontier_report.py "$out"
python3 frontier_report.py "$out" --spells
python3 frontier_report.py "$out" --verify
for stage in pilot confirm spells verify; do
    cmp "$out/frontier-$stage.json" "frontier-$stage.json"
done
python3 frontier_replay.py "$out/replay"
python3 -m unittest discover
```
