# End-to-end — paired completion

<!-- campaign end-to-end-full1 -->
## Paired completion · full1

**[Clean pair](../test-reports/clean.md) failed at the jail approach.** [One failed fixture, zero fresh passes](../evidence/end-to-end-full1.json#L3). [Campaign 193](../evidence/end-to-end-full1.json#L1) used Bun 1.3.14 and 400 ms ticks on [`e87f077c`](https://github.com/notdiogenes/rs-sdk/commit/e87f077c2ef4d10dc4217eebcaa23266c017df2f). [Seed `262190084633637`](../evidence/end-to-end-full1.json#L7) ran for [1171.614 seconds](../evidence/end-to-end-full1.json#L8).

Both characters started at the Guild with 55 points, J0 and [no quest items](https://github.com/notdiogenes/rs-sdk/blob/e87f077c2ef4d10dc4217eebcaa23266c017df2f/control/bench/projects/heroes-quest/full_cases.py#L11-L30). [Black Arm launched after Phoenix acquired the gloves](https://github.com/notdiogenes/rs-sdk/blob/e87f077c2ef4d10dc4217eebcaa23266c017df2f/control/bench/projects/heroes-quest/heroes_full.py#L84-L98). Ticks below come from each controller’s own trace.

| Confirmed event | [Phoenix primary](../evidence/end-to-end-full1.json#L8) | [Black Arm partner](../evidence/end-to-end-full1.json#L5113) |
| --- | ---: | ---: |
| Quest accepted | [50](../evidence/end-to-end-full1.json#L50) | [708](../evidence/end-to-end-full1.json#L5155) |
| Ice Queen credit → ice gloves 1580, 0 → 1 | [684 → 689](../evidence/end-to-end-full1.json#L496-L501) | [1197 → 1202](../evidence/end-to-end-full1.json#L5593-L5598) |
| Fire Bird credit → feather 1583, 0 → 1 | [1330 → 1333](../evidence/end-to-end-full1.json#L1232-L1237) | [1838 → 1841](../evidence/end-to-end-full1.json#L6327-L6332) |
| Oil brewed → one oily fishing rod 1585 | [1557 → 1563](../evidence/end-to-end-full1.json#L1506-L1518) | [2063 → 2069](../evidence/end-to-end-full1.json#L6597-L6609) |
| Last handoff, `eel-entry` → `eel-jail` at (2889, 9831), 99 HP, neither key | [1795 · 16 Prayer](../evidence/end-to-end-full1.json#L1700) | [2305 · 44 Prayer](../evidence/end-to-end-full1.json#L6788) |

On the [jailer walk](https://github.com/notdiogenes/rs-sdk/blob/e87f077c2ef4d10dc4217eebcaa23266c017df2f/control/tasks/quests/heroes-quest/eel-jail.ts#L16-L26), both clients rejected the waypoint (2907, 9696) from (2907, 9720). The [map](https://github.com/notdiogenes/rs-sdk/blob/e87f077c2ef4d10dc4217eebcaa23266c017df2f/server/content/maps/m45_151.jm2#L6031-L6046) places [double doors 1519 and 1516](https://github.com/notdiogenes/rs-sdk/blob/e87f077c2ef4d10dc4217eebcaa23266c017df2f/server/content/scripts/doors/configs/doubledoors.loc#L43-L69) between those tiles at z9698. Neither trace confirms a crossing.

- [Phoenix recorded 656 stalls at that position from tick 1898 through 2552](../evidence/end-to-end-full1.json#L1823-L5112). It ended with zero Prayer, [SIGTERM](../evidence/end-to-end-full1.json#L5113) and [exit 143](../evidence/end-to-end-full1.json#L9).
- [Black Arm recorded 116 from tick 2410 through 2523](../evidence/end-to-end-full1.json#L6918-L7496). With one Prayer point last observed, it dispatched prayer 14 at tick 2524, timed out and [reported “Unconfirmed Protect from Melee in Taverley dungeon.” at tick 2536](../evidence/end-to-end-full1.json#L7496-L7501).

**Next check.** Replay this seed. Confirm both clients cross the doors, [recheck Prayer after a toggle](https://github.com/notdiogenes/rs-sdk/blob/e87f077c2ef4d10dc4217eebcaa23266c017df2f/control/tasks/quests/heroes-quest/eel-entry.ts#L65-L70) and [enter Velrak’s cell with key 1591](https://github.com/notdiogenes/rs-sdk/blob/e87f077c2ef4d10dc4217eebcaa23266c017df2f/control/tasks/quests/heroes-quest/eel-jail.ts#L70-L92). The [trades, rewards, reruns and saved reloads](https://github.com/notdiogenes/rs-sdk/blob/e87f077c2ef4d10dc4217eebcaa23266c017df2f/control/bench/projects/heroes-quest/heroes_full.py#L317-L361) remain unverified.
<!-- end end-to-end-full1 -->
