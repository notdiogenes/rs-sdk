# Doric mining seed coverage

24 December 2026 · [Sanitized results](doric-seeds.json) · [Reproduction instructions](../../../../docs/agents/lockstep.md#select-regression-seeds) · [Updated replay rules and retest](doric-verdicts.md)

**Four runs covered the seven registered behaviors.** Two campaign seed values were enough when combined with specific test conditions. The ordinary seed search covered four behaviors and missed all three that required the gem and depletion probes in this experiment. These are exact minima over the recorded runs. [Coverage matrix and selections](doric-seeds.json#L557-L597)

| Case | Verified effect |
| --- | --- |
| 102 with `compete` | Twelve successful rolls with no active target loss or bonus branch. This occurred in discovery and replay. |
| 101 with the retry probe | Two failed clay rolls followed by success on the same rock. This covers retry and repeated retry handling. |
| 101 with the sapphire probe | The game awarded an uncut sapphire. The same gem persisted after delivery and reattachment. |
| 101 with the competition probe | After the selected clay rock depleted at tick 171, mining succeeded there at tick 179. After the iron rock depleted at tick 269, mining succeeded at a different iron rock at tick 278. |

All four verified the shared delivery behavior. The saved journal was complete, with one quest point, 180 coins, the pickaxe, 53,749 Mining XP and zero leftover ores. The sapphire, two misses and active rock losses were explicit interventions. [Replay and probe evidence](doric-seeds.json#L598-L960) · [Intervention code](../../../../server/engine/tools/lockstep/mining.ts)

## Search and replay

The [offline screen](../mining-screen.mjs) evaluated campaign seeds 1 through 32,768 at the mining draw positions observed under 101 and competition positions observed under 102. Those two calibration runs count toward the 14 distinct seeds run in the game. Of the 14, eight were ordinary trials and six used competition. All passed the resolver, delivery and reload checks. [Input and trial data](doric-seeds.json#L1-L557)

The [selector](../seed_coverage.py) found eight equally small pairs. Four first-pass runs could each pair with either of two runs showing multiple consecutive misses. The unperturbed pair was **15472 and 16065**. A single trace cannot simultaneously have no misses and consecutive misses. The permanent baseline 101 stays pinned separately. [Equivalent cases](doric-seeds.json#L960-L1004)

Three of five replays lost a previously observed behavior. Both 15472 and 8014 lost their consecutive misses, and 16065 needed a retry. The replay command returned a coverage failure for the unperturbed pair even though both quests passed. No unforced run awarded a gem or depleted an active target. Keep the fixed 101 baseline and use the named probes when a particular recovery matters. Treat the seed search as discovery. [Replay differences](doric-seeds.json#L598-L782) · [Timing limitations](../../../../docs/agents/lockstep.md#doric-mining-regression)

The 23 gameplay runs comprise 14 discovery trials, five replays and four targeted trials. The first retry probe completed gameplay and reload but its report parser failed on an injection marker. Its saved trace was rechecked and the corrected command was run again. All 23 initial and checkpoint save pairs matched their receipt hashes. No gameplay run earned release credit. [Probe records](doric-seeds.json#L783-L960) · [Validation](doric-seeds.json#L961-L1020)

## Local checks

The script bench passed 58 tests and skipped four opt-in tests. The Falador bench passed 22 tests and the scoped Bun suites passed 38. The engine type check still reports the two previously recorded errors in the websocket compression benchmark. The CLI also reconstructed all 14 discovery trials from archived observations with identical rankings. [Results](doric-seeds.json#L1005-L1020) · [Prior type check](doric.md#validation-and-limits)

The discovery runs used a local working tree whose mining adapter and lockstep engine file hashes match [the discovery commit](https://github.com/notdiogenes/rs-sdk/commit/4eca88426c89ff8f25013ebd56d6124df2be9b71). The explicit probe files match [the follow-up commit](https://github.com/notdiogenes/rs-sdk/commit/98e945e9e42d9d53eb7837923b150a92aeb71710). The original 101 [timing receipt](doric-mining.json) predates this search and is excluded.
