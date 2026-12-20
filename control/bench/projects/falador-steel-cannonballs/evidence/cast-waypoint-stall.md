# Cast empty-bank recovery encountered the same gate

**Failed, zero credit.** The [mining incident](cast-dead-dispatch.md) in campaign 220659381535066, fixture 39474434853309, preceded a second problem during the same invocation. [Gate movement evidence](cast-waypoint-stall.json) captures the return from Al Kharid on life 3. The [steel fixture](steel-waypoint-stall.md) independently reproduced the same rejected walk.

| Client tick | Observation |
| --- | --- |
| 184, 1306 | Lite dispatched a walk toward (3053, 3302) during earlier returns to Falador. |
| 2522 | Reached two coal at (3303, 3300) with the retained pickaxe. |
| 2724 | Dispatched Open on gate 1553 at (3053, 3283). |
| 2731 | The client rejected the walk to (3053, 3302) from (3054, 3283). |
| 2735, 2743, 2759 | From (3053, 3283), further attempts targeting the same waypoint returned “Failed to walk”. |

Use the [cast seed replay](cast-dead-dispatch.md#replay) for the full incident. Test the gate directly if revised ore selection no longer visits this return route.
