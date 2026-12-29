# Canifis travel regression

Run `python3 -B control/bench/canifis-travel.py ../new-output-directory` from a prepared checkout. Append case names to select individual scenarios. The [fixture](canifis-travel.py) seeds isolated lockstep games with maxed melee and seed 227. The [driver](canifis-travel.ts) uses Fleet Desk's `runFleetTravel`. Only the fixture sets varp 302.

At `0ece6053`, the carried case stopped on tick 43 at (3440, 9887) with “Could not confirm landing after crossing dialogue.” [The barrier](../../server/content/scripts/areas/area_mausoleum/scripts/holy_barrier.rs2#L1-L9) requires passage access. [Drezel](../../server/content/scripts/areas/area_mausoleum/scripts/drezel.rs2#L126-L147) grants access after a separate warning.

## Local lockstep results

The following runs used the patched executor on top of `0ece6053`. Each case checked the tile, quest journal, quest points, inventory Wolfbane count, survival and closed dialogue and modal state at finish and after reload. These are local simulations only. They do not establish A Pirate's live account state.

| Case | Initial stage | Drezel talks | Observed result | Finish tick | Reload tick |
| --- | ---: | ---: | --- | ---: | ---: |
| carried | 60 | 1 | Canifis | 108 | 6 |
| banked | 60 | 1 | Canifis with no dagger in inventory | 105 | 5 |
| lost | 60 | 2 | Canifis with one replacement | 139 | 5 |
| direct | 61 | 0 | Canifis | 65 | 6 |
| repeat | 60 | 1 | Canifis, back to (3405, 3506), then Canifis again | 460 | 10 |
| interrupted | 60 | 2 | First warning closed, new refusal, warning completed, Canifis | 209 | 6 |
| incomplete | 10 | 0 | Travel rejected at the starting tile | 7 | 8 |
| surface | 60 | 1 | Canifis from (3405, 3506) | 243 | 7 |

Canifis was (3495, 3489) on floor 0. All cases except `surface` started at (3440, 9894) on floor 0. Reload ticks belong to the restarted world.

## Design boundary

The [planner and executor](../../sdk/navgrid/README.md#L8-L14) have separate roles. The [catalog entry](../../sdk/navgrid/transports.json#L51) requires the completed journal and defines the refusal and warning text. The [executor](../../sdk/navgrid/travel-executor.ts#L445-L496) only talks after a fresh refusal. It rechecks passage after the warning, a confirmed replacement, or one interrupted warning. Only an observed landing completes the crossing. The [guard tests](../../sdk/test/toolkit-travel.test.ts#L554) cover direct passage, an incomplete quest, stale dialogue and an unexpected menu.

## Replay on d4efaeed with the patch

- The round trip arrived at Canifis on tick 106, at (3405, 3506) on tick 265 and in Canifis again on tick 460. The game log recorded one Drezel interaction across the two entries. Finish and reload checks passed on ticks 461 and 7.
- The interrupted case closed the warning on tick 29. The executor checked the barrier again and received a new refusal before the second interaction with Drezel. It completed the warning and landed at (3423, 3485).
  It reached Canifis on tick 206. Finish and reload checks passed on ticks 207 and 7.
- All 95 tests in the six travel suites passed (toolkit travel, Brimhaven travel, toolkit transport catalog, travel route, dashboard travel runtime and dashboard travel supplies). All 53 tests in `bun run test:progression` passed.

## Paterdomus gate regression

Run `python3 -B control/bench/canifis-travel.py ../gate-replay surface repeat` in a prepared checkout.
The engine moves the player through these gates. On `bba582dbe`, the walker opened gate 3445 while
heading for (3430, 9897), landed at (3432, 9897), then walked back toward the approach.
The surface audit recorded three attempts at gate 3445 on ticks 120, 128 and 133.
Both scenarios still reached Canifis. The controller now asserts the exact gate sequence.

| Local replay | Gate IDs in order | Stalled waypoints | Finish tick | Reload tick |
| --- | --- | ---: | ---: | ---: |
| Surface before | 3444, 3445, 3445, 3445 | 3 | 238 | 12 |
| Surface with fix | 3444, 3445 | 0 | 227 | 8 |
| Round trip before | 3445, 3444, 3444, 3445, 3445, 3445 | 5 | 458 | 8 |
| Round trip with fix | 3445, 3444, 3444, 3445 | 0 | 447 | 7 |

Counts come from `interactLoc` actions for the two gates and `travel-waypoint-stalled` events in each local task log.
