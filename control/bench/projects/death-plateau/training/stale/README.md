# Native Net recovery · Death Plateau

The [initial lockstep failure](../evidence/fish/228-before/failure-events.json) combined a planner timeout with an old SDK observation during Fishing training. A native replay is needed because the [private planner](../../../../../../sdk/navgrid/planner-client.ts) uses a wall-clock deadline and [supply freshness](../../../../../tasks/supply-freshness.ts) depends on the age of the latest client state. The ordinary [level and full-kit checks](../README.md) remain separate.

This [isolated R02 case](suite.json) starts the ordinary quest at Catherby after Saba with Fishing 19, Cooking 15, one trout missing and a stored big net. The [preload](boundary.mjs) is restricted to the private account and local gateway. It suppresses the first matching Net planner request and withholds incoming state updates only through that action. It leaves the engine clock, client timestamp and SDK response to the running game. The [adapter](adapter.py) requires a failed dispatch, genuinely stale observation, two distinct living ticks in the same life, fresh journal preflight, another Net dispatch and an observed catch with positive Fishing XP. It stops at the first productive recovered cast. The actual inventory and skill totals must survive logout and reload.

From the pinned checkout use a fresh diagnostic output directory.

```sh
python3 control/bench/script-project/main.py run control/bench/projects/death-plateau/training/stale/suite.json trainer "$(mktemp -d)/run" --candidate . --engine . --realtime --seed 228 --case stale-net
```

This test isolates one [native interruption](../../../../../../docs/agents/lockstep.md). It earns zero fresh cohort credit. A restart or disconnected-client reattachment, a second death, the complete kit and the final owner run require their own observations.

## PASS · candidate c648a11a

Campaign seed 228, fixture seed 212652075522765. The [runner](evidence/228/summary.json) recorded 180,832 ms and 0 fresh gate passes. [Receipt](evidence/228/001-stale-net.json) · [Chronological events](evidence/228/events.json)

The [engine observation](evidence/228/001-stale-net.json) recorded a 400 ms tick. The [SDK trace](evidence/228/events.json) shows 30 withheld updates, a 12,024 ms request and a state age of 12,084 ms. Net failed at tick 87 with `route_search_unavailable`. Fresh ticks 118 and 119 preceded journal re-entry. The first recovered Net request began at 221 and dispatched by 258. The cast gained 300 XP with no counted fish. A second Net at 298 gained 527 XP and produced one raw mackerel at tick 312. [Cast observations](evidence/228/events.json) [Live and reloaded state](evidence/228/001-stale-net.json) retained Fishing 21 at 3,647 XP, backpack, gear, tile (2836, 3432, 0), zero quest points and the in-progress journal. The dialogue open at live tick 313 was closed on reload at tick 3. This checkpoint stops during training and does not claim reward cleanup.
