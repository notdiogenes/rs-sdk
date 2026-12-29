# Fleet Desk PvP Assistant · mixed combat styles

The helper selected the matching protection prayer on **28,182 of 33,792** paired observations (83.40%), up from 19,840 (58.71%). The prayer already active **before** the observation matched less often, falling from 33.01% to 31.84%. These are local decisions on scripted inputs. No damage rolls, wins or server prayer activation times were measured. [Counts](style-reads.json) · [Replay](style-reads.ts) · [Baseline](https://github.com/notdiogenes/rs-sdk/tree/8cdb0c96e786685991b948a2ca7646bccc4e0bcd)

| Observation | Paired decisions | Previous choice correct | Updated choice correct |
|---|---:|---:|---:|
| Escape | 16,896 | 61.39% | 83.40% |
| Deathmatch | 16,896 | 56.03% | 83.40% |
| One tile away | 22,418 | 48.09% | 80.77% |
| Staff equipped, spell intended | 2,882 | 44.41% | 100% |
| Manual Wind Bolt with visible cast | 3,036 | 42.82% | 100% |
| Wind Bolt projectile | 2,772 | 49.78% | 100% |
| Staff swing with animation | 2,838 | 100% | 100% |
| Staff swing without animation | 2,530 | 100% | 0% |
| Manual spell without visible cue | 3,080 | 38.31% | 0% |

Rows overlap. The last two cases deliberately hide the attack and present misleading equipment. They account for all 5,610 misses. The updated helper changed protection 23,078 times, up from 15,548, on these independently sampled attacks. The replay offers no estimate of how often each case occurs in play. [Raw results](style-reads.json) · [Cue selection](../../../server/engine/tools/lockstep/combat-read.ts)

## What was exercised

The [paired runner](style-reads.ts) advances both versions of the browser helper in lockstep using the [simulator's seeded random stream](../../../server/engine/tools/lockstep/clock.ts). Each combination uses the same 64 streams of 24 exchanges. Each exchange supplies a fresh hit and five ticks, with a prayer request reflected in the next tick. The first observation starts without protection. Neither helper sees the scorer's style label. Supplies and prayer levels are fixed. The browser decoder has [separate packet tests](../../../server/webclient/src/bot/PvpAssistant.test.ts).

The six setups use a bronze scimitar, bronze dagger, rune darts, shortbow, staff of air with Wind Bolt, and Ancient staff with Ice Blitz. Each runs Defend and Retaliate under both fight policies. The previous helper declined all 128 Wind Bolt Retaliate starts. The new helper armed in all 128 and matched 2,562 of their 3,072 decisions. These decisions are excluded from paired totals. [Results](style-reads.json)

## Reproduce

Use a separate checkout of the baseline. Run these commands from the root of the updated project. The generated lookup comes from the game definitions in [combat](../../../server/content/scripts/skill_combat), [magic](../../../server/content/scripts/skill_magic) and the [ID packs](../../../server/content/pack). [Generator](generate_combat_data.py)

```sh
python3 control/bench/pvp/generate_combat_data.py --check
bun test control/fleet-pvp-assistant.test.ts server/webclient/src/bot/PvpAssistant.test.ts
git worktree add --detach ../rs-sdk-style-baseline 8cdb0c96e786685991b948a2ca7646bccc4e0bcd
bun control/bench/pvp/style-reads.ts ../rs-sdk-style-baseline > /tmp/style-reads.json
diff -u control/bench/pvp/style-reads.json /tmp/style-reads.json
```
