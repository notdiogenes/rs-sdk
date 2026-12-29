# One adaptive PvP model

**Proposal for the next local experiment.** Train one model that learns when to fight, pursue or retreat from visible combat history. Keep a single action controller in charge of equipment, attack cooldowns, queued casts, meals and movement. Test whether adaptation earns its complexity against a simple choice at the start of each fight. [Pursuit results](PURSUIT-V8.md) · [Earlier pre-fight routing](FRONTIER-II.md)

## Start with a strong baseline

For safety 50, freeze the following choices before testing on new seeds. Use them as the control for the learned model. These choices draw on the current results and have no independent evaluation as a combined model yet.

| Setting | First control | Reason to test it |
|---|---|---|
| Level 1 Escape | Frontier | It scored 0.8977 vs Depth's 0.8955. The paired interval for the difference includes zero. |
| Level 30 Escape | Pursuit | It scored 1.2847 vs 0.9901 for Frontier, with 82 additional deaths. |
| Deathmatch, both starts | Reaper | It won 1,105 of 1,408 starts vs 986 for Frontier. |

[Fixed field](pursuit-v8/scores.csv) · [Paired differences](pursuit-v8/paired.csv)

## The first decision to learn

**Should I give up the next attack to have Entangle ready?** The current version commits once based on departure timing. The runner experiment suggests testing protection and recent movement together. Each entry below is surviving KOs / deaths per 256 starts with the first walk ordered on tick 24. [Nine-profile results](pursuit-v8/runners.csv)

| Protection | Conventional | Always reserve |
|---|---:|---:|
| Magic | 58 / 0 | 107 / 0 |
| Melee | 215 / 0 | 189 / 9 |
| Reactive | 21 / 0 | 30 / 16 |

At each estimated thaw, predict the change in Escape score if the hunter reserves the next cast. Compare three rules on untouched seeds. First use Pursuit's existing tick cutoff. Then use the visible overhead at thaw. Finally use the recent history of overhead changes, distance, displacement, damage, supplies and the hunter's last swing. The table groups by assigned protection script. A live policy may see only observed overheads. Never feed the assigned label to the learner. [Observation fields](../../../server/engine/tools/lockstep/duel-client.ts) · [Current decision](../../../server/engine/tools/lockstep/breakaway.ts)

## Train one policy

1. **Collect paired decisions.** In training only, replay the same seed and action history up to a decision. Continue twice from an identical observed history, once with each choice. Compare outcomes through the end of the fight, including the cost of losing contact or dying. Match the recorded history before attributing a difference to the decision. Reuse the [paired-window check](breakaway_report.py) and keep all continuations of a seed in the same data split.
2. **Use specialists as teachers.** Collect examples from Reaper for KO pressure, Frontier and Depth for survival, Rush for openings and both pursuit controls for recasts. Train a shared recurrent model to predict the outcome of each available tactic. Give it mode, starting level, safety and recent visible frames. Mask actions incompatible with the current rules. Keep opponent names, future position, hidden timers and seed out of the inputs. Avoid treating every teacher action as correct.
3. **Preserve execution state.** Have the model choose intent at meaningful decisions such as an opening, a confirmed hold, thaw, splash, renewed melee contact or low HP. Let one deterministic controller issue the tick's legal action. Keep its history when intent changes. A hunter should be able to abandon pursuit when the opponent turns back. Begin with the reservation decision alone, then add pressure and disengagement separately. [Existing controller](../../../server/engine/tools/lockstep/tactics.ts)
4. **Score the result by mode.** At safety 50 estimate win probability plus 0.8 times survival probability in Escape, and surviving KO probability in Deathmatch. Track survival and lost contact separately even when an aggregate score improves. Use DPS, conversion and first-legal recasts to diagnose changes. [Metric definitions](BENCHMARK.md#reading-the-scorecard)

## What would justify a release?

Freeze the pre-fight control, the observation-only rule and the learned version before evaluation. Use paired seats, fresh seeds, two independent blocks, all four level/mode cells and the unchanged [permanent field](permanent_pool.py). Include a separate opponent set with randomized departures, feigned retreats, prayer changes and turns back into combat. Add stairs and logout only after the simulator can verify those terminal events.

Report the weakest matchups, score differences with paired intervals, mortality, lost contact and the rate of unnecessary switches. Require a repeatable gain over the simple control, with survival limits agreed before play. Replay representative switches through Lite and the packaged Arena, and measure tick cost, CPU and memory against the [current package](ARENA.md#cpu-optimized-package-on-2026-12-28) before replacing any opponent. The release should load one model and keep one history per fight.
