# v15 · Population Combat at intermediate depths

**Equipment explains most of the observed 24-tile escape gap.** With the same fixed Arena loadouts, the direct controller and browser assistant each escaped twice in 256 starts. With the same varied browser loadouts, the counts rose to 47 and 43. The gain was specific to escaping. Browser recorded 154 deaths against Arena’s 133 in the original venue configurations. [Scorecard](v15-midpoint-referee/qualification.json) · [Individual fights](v15-midpoint-referee/starts.json.gz)

## Which fighter’s equipment matters?

These 24-tile comparisons hold the checkpoint, v14 hunter, starting lane, seat and random streams fixed. Each row contains 256 starts. Varied kits cover weapons, spellbooks, runes, armour, food and prayer. The interventions change a fighter’s whole kit. They cannot identify a specific item as the cause. [Browser loadouts](browser_qualifier.py) · [Arena loadout](v14_study.py) · [Controls](v15_midpoint_referee.py) · [Scores](v15-midpoint-referee/qualification.json)

| Controller | v15 kit | v14 kit | Personal escapes | KO wins | Deaths | Timeouts | Hunter alone exited |
|---|---|---|---:|---:|---:|---:|---:|
| Arena | Fixed | Fixed | 2 | 121 | 133 | 0 | 0 |
| Arena | Varied | Fixed | 2 | 5 | 249 | 0 | 0 |
| Arena | Fixed | Varied | 28 | 209 | 19 | 0 | 0 |
| Arena | Varied | Varied | 47 | 51 | 157 | 0 | 1 |
| Browser | Fixed | Fixed | 2 | 128 | 125 | 1 | 0 |
| Browser | Varied | Varied | 43 | 56 | 154 | 3 | 0 |

With the direct controller, swapping the hunter’s kit alone raised escapes by 10.2 percentage points (paired 95% interval +3.9 to +18.0). Swapping both raised them by 17.6 points (+9.0 to +27.0). Switching from the direct controller to the assistant with both kits varied changed escapes by −1.6 points (−7.0 to +3.9). The effects depend on the combination of kits. [Paired estimates](v15-midpoint-referee/qualification.json)

## Other venue differences

Arena starts both fighters immediately and permits area spells. The assistant uses visible client observations and contact confirmation. The intermediate contact control also enables native retaliation. Each row below changes the listed configuration with both kits varied. Counts are personal escapes per 256 attempts. [Interaction rules](../../../server/engine/tools/lockstep/duel-combat.ts) · [Fixture](../../../server/engine/tools/lockstep/mixed-fixture.ts) · [Results](v15-midpoint-referee/qualification.json)

| Configuration | 6 tiles | 24 tiles | 48 tiles |
|---|---:|---:|---:|
| Direct, simultaneous, area spells allowed | 159 | 47 | 17 |
| Direct, simultaneous, area spells disabled | 177 | 50 | 20 |
| Direct, wait for contact, native retaliation | 157 | 47 | 14 |
| Full browser assistant | 156 | 43 | 8 |

The venue setup also mattered near the boundary. With both fighters on fixed kits, six-tile escapes rose from 80 in Arena to 114 in browser. With varied kits, the direct and browser controllers differed by only three escapes at that depth. [Scorecard](v15-midpoint-referee/qualification.json)

## Did more branches uncover escapes?

Each venue and depth has 32 openings, with both seats for 16 fresh seeds. Each opening has eight sampled action streams. A contrast means at least one personal escape and one death in the same opening. The last columns compare how many openings yielded that contrast in the first two branches and in all eight. Escape counts include verified logouts. [Depth panels](v15-midpoint-referee/qualification.json) · [Trajectories](v15-midpoint-referee/starts.json.gz)

| Tiles | Arena escapes / 256 | Browser escapes / 256 | Arena contrasts, 2 → 8 | Browser contrasts, 2 → 8 |
|---:|---:|---:|---:|---:|
| 6 | 80 | 156 | 6 → 29 | 4 → 17 |
| 24 | 2 | 43 | 0 → 1 | 7 → 13 |
| 32 | 1 | 32 | 0 → 1 | 2 → 9 |
| 40 | 0 | 22 | 0 → 0 | 3 → 7 |
| 48 | 0 | 8 | 0 → 0 | 0 → 4 |
| 64 | 0 | 6 | 0 → 0 | 0 → 4 |
| 80 | 0 | 3 | 0 → 0 | 0 → 3 |
| 96 | 0 | 2 | 0 → 0 | 1 → 2 |

At 48 tiles and beyond the 19 browser escapes came from just four seeds. Both 96-tile escapes were logouts. I recommend sampling 8–20 tiles with fixed kits and 24–40 with varied kits. Keep a shared policy and cross-test both kit sets in both venues before raising the full-depth budget. [Fight records](v15-midpoint-referee/starts.json.gz)

## Reproduction

The local Referee used the frozen [v15 · Population Combat update 8](v15-population/model.json) against the same v14 hunter at safety 50. It ran 4,096 primary fights and 4,096 controls capped at 320 ticks. There was no training or checkpoint selection. The number of independent seeds is 16. The paired bootstrap resamples whole seeds within each level, retaining all seats and branches. Each browser equipment group has two seeds. These tests cover Wilderness Escape against a hunter. They do not establish the cause of Deathmatch differences. [Referee](v15_midpoint_referee.py) · [Checks](test_v15_midpoint_referee.py)

Run from this directory with a scratch folder for the local engine. The archived path columns are tick, own X, own depth, opponent X, opponent depth, own HP, opponent HP, own food and own prayer. The kit field names the seed’s browser equipment group even in the fixed-kit controls. [Archive](v15-midpoint-referee/starts.json.gz) · [Path extraction](v15_population_referee.py)

```sh
python3 v15_midpoint_referee.py /tmp/v15-midpoint
python3 -m unittest test_v15_midpoint_referee
```
