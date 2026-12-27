# Wilderness tactics

These trials used the original level 7 site. Use the [original revision](https://github.com/notdiogenes/rs-sdk/tree/0f5bf71d8812a7775aae4b355a2d7fef6e3467bb) for replays. The [safety 50 replication](SAFETY50.md) uses level 30.

**Keep the current opponent as default.** The opt-in challenger scored fewer
wins and survived fewer fights at each safety in the [paired test](field-evaluation.json).
Use [Tactical tribrid · Test](ARENA.md) for practice. Select a specific
Entangle tactic or leave it on [Model choice](field-model.json).

For the next experiment, see [learning when to use Entangle](FREEZE.md).

## What was tested

* [Players describe](https://www.reddit.com/r/2007scape/comments/g47a1i)
  stepping out from a frozen opponent's tile to hit and then returning
  underneath. They also describe moving behind terrain between attacks.
  The [controller](../../../server/engine/tools/lockstep/field.ts) uses
  the visible Entangle impact, target tile, prayer and rune changes to time
  a Flames of Zamorak attack between moves. A splash does not enable the sequence.
* A [2007 guide](https://forum.tip.it/topic/143185-the-guide-to-effective-pking-f2p/)
  recommends binding and backing away to force a melee opponent to chase.
  The kite option targets a two-tile gap. Catch delays the first attempt
  until visible target HP is at most 55. Both skip new casts at 22 HP or below.
* [The game spell](../../../server/content/scripts/skill_combat/configs/magic/magic_combat_spells.dbrow)
  consumes four nature, five water and five earth runes. Its configured 24 ticks
  halve under Protect from Magic. [The PvP script](../../../server/content/scripts/skill_combat/scripts/pvp/pvp_magic.rs2)
  checks five ticks of immunity and stops enforcing the bind at a distance over ten.
  The policy limits attempts to three per fight. The referee checks freeze status
  separately when a walk is cancelled.
* The [starting tiles](../../../server/engine/tools/lockstep/gear.ts) are
  (3090, 3525) and (3093, 3525) at level 1, or (3106, 3574) and (3109, 3574)
  at level 7. The [simulator](../../../server/engine/tools/lockstep/pvp.ts)
  checks movement and both sightlines for the two northern cover tiles.
  Cover uses those specific positions and falls back to walking under along
  the opening lane. Off that lane, ordinary tribrid combat resumes after a bind.
  This limits the movement options against a roaming human.

## Results

[Training](field_rl.py) fit a contextual bandit above the [existing tribrid Q
network and prayer forecaster](TRI-RL.md). The upper layer selects a tactic
per safety, location and rule set. The lower weights stayed fixed. Each
[generation](field-training.json) used 12 seeds and both seats against a
rotation of release, rush, robe, dart and self-play opponents. Generation
two faced the preceding selections in self-play. Each choice maximized
the [existing win and survival utility](mobile.py) over its generation.
There were 1,008 fights per generation.

The [held-out comparison](field-evaluation.json) used seeds 75200000–75200011,
swapped seats, changed scripted timings and froze all opponents. Each cell
shows **wins / survivals in 96 fights** against the same panel. Survival
includes escape and contact draws. The four round settings each contribute
24 fights per cell. These are repeated seeds across settings.

| Safety | Tactical | Original Q model | Arena release |
| --- | ---: | ---: | ---: |
| 0 | 42 / 58 | 58 / 73 | 57 / 81 |
| 50 | 25 / 61 | 30 / 70 | 37 / 69 |
| 100 | 21 / 66 | 36 / 76 | 38 / 75 |

The [evaluation](field-evaluation.json) counted 739 rune-confirmed Entangles,
393 visible impacts and 406 same-tile ticks. The [training runs](field-training.json)
counted 558 and 608 ticks behind cover for the hugging option. The final
[selection](field-model.json) never chose hugging. These counters record
positions in the first 12 ticks after a visible impact. They do not establish
how much damage the movement prevented.

## Reproduce locally

Run from the repository root with the [arena prerequisites](ARENA.md).
Use a fresh output directory. Start with one worker before increasing to four.

```sh
python3 control/bench/pvp/field_rl.py field-run --jobs 4 --count 12
python3 control/bench/pvp/field_rl.py field-run --jobs 4 --count 12 --evaluate
python3 control/bench/pvp/field_replay.py field-check
python3 control/bench/pvp/arena.py --group field --deep --deathmatch --safety 50
```

[Four paired Lite replays](field_replay.py) matched the direct simulator and
both server configurations across 638 frames. The [comparator](mobile_compare.py)
checks observations, decisions, terminal state and the raw Lite traces.

| Case | Seed | Frames | Outcome |
| --- | ---: | ---: | --- |
| Level 7 cover drill | 74101006 | 177 | KO |
| Level 1 self-play, walk under | 75100003 | 209 | KO |
| Level 7 escape attempt | 74101000 | 99 | Contact draw |
| Level 1 kite | 74101001 | 153 | KO |

The [round referee](../../../server/engine/tools/lockstep/manual.ts) resets
a player who leaves the deathmatch area to their own spawn. In open level 7
rounds, a gap of 12 tiles ends the fight in a draw. At either depth the
southern Wilderness boundary remains an escape in open rounds.

The local Fleet Desk browser check started with the release at level 1,
switched to the level 7 cover drill in a safety 50 deathmatch, observed
Entangle followed by cover moves and Flames casts, then reset to mixed melee
at safety 100, level 1 with escape enabled. The server was stopped afterward.
