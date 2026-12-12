# End-to-end — paired completion

## MVP passed · full4

**Both accounts completed Heroes’ Quest from J0, saved J15 and reran cleanly.** [Full4](../evidence/end-to-end-full4.json) ran the [47828f8 controller](https://github.com/notdiogenes/rs-sdk/commit/47828f8f3ad1a3ccc12c1363bd8f389f32add91b) on the packed f15d628 engine with Bun 1.3.14. The local 140 ms replay took 769.496 seconds. One verified, zero failures, zero fresh passes. The separate 400 ms island result below starts later in the quest. Full release qualification and live verification remain open.

| Confirmed handoff | Phoenix tick | Black Arm tick |
| --- | ---: | ---: |
| Accepted at 55 QP | 81 | 579 |
| Gloves and exit | 783 | 1295 |
| Fire feather | 1223 | 1742 |
| Cooked lava eel | 2484 | 3002 |
| Key transfer | 4164 | 4116 |
| Candlestick transfer | 4490 | 4455 |
| Armband | 5003 | 5018 |
| Reward at 56 QP | 5263 | 5265 |

[Both named trades](../evidence/end-to-end-full4.json#L86-L90) conserved the key and candlesticks. Each [reward](../evidence/end-to-end-full4.json#L95-L100) consumed 1583, 2149 and 1579 exactly once. The [earned reruns](../evidence/end-to-end-full4.json#L91-L94) exited zero and the [reloaded saves](../evidence/end-to-end-full4.json#L177-L181) retained J15 and 56 points. Both roles used one life. [Reproduction](../README.md#fast-diagnostics-for-193).

## Brimhaven to two saved J15s

**Passed from the island at 400 ms.** The [two-player result](../evidence/brimhaven-j15.json) used [47828f8](https://github.com/notdiogenes/rs-sdk/commit/47828f8f3ad1a3ccc12c1363bd8f389f32add91b) and the packed f15d628 engine. [Replay from J2 and J7](../README.md#reproduce-the-brimhaven-handoff). This starts after the outbound ferry and earns zero fresh credit.

| Verified event | Phoenix | Black Arm |
| --- | --- | --- |
| Key transfer | 0 → 1 | 1 → 0 |
| Candle transfer | 0 → 1 | 2 → 1 |
| Armband exchange | Straven, tick 1120 | Katrine, tick 1162 |
| Reward | 55 → 56 QP, tick 1377 | 55 → 56 QP, tick 1418 |
| Separate saved login and rerun | J15, unchanged | J15, unchanged |

The [exit fix](https://github.com/notdiogenes/rs-sdk/commit/ba1d51b758a8f2912896a42723f0242ff467d216) takes Phoenix up ladder 2405 after Straven. Both players submitted one feather, eel and armband, closed the reward interface and retained the same XP, items and points on rerun. The [earlier island trial](https://github.com/notdiogenes/rs-sdk/issues/193#issuecomment-7657279920) disconnected after both trades.

## Paired completion · full3

[Full3](../evidence/end-to-end-full3.json) used f15d628, campaign 193, fixture 262190084633637, 400 ms. Both earned gloves. Phoenix prepared for Entrana. The clients disconnected before either reward. Failed after 429.175 seconds with zero fresh passes. The cause was unconfirmed.

<!-- campaign end-to-end-full2 -->
## Paired completion · full2

**Both characters passed the jail, then Black Arm stopped at Grubor’s door before the key exchange.** [Campaign 193, fixture 262190084633637](../evidence/end-to-end-full2.json#L1-L8) ran on [c30b2c4](https://github.com/notdiogenes/rs-sdk/commit/c30b2c49a2783842b1a965090f5ee5e331ea9085) for 1,736.432 seconds. This [clean replay](../test-reports/clean.md#joint-run-through-the-jail) failed and earned zero fresh passes.

| Effect | Phoenix tick | Black Arm tick |
| --- | ---: | ---: |
| Ice gloves received | [509](../evidence/end-to-end-full2.json#L488) | [1090](../evidence/end-to-end-full2.json#L3860) |
| Feather ready | [1168](../evidence/end-to-end-full2.json#L1236) | [1735](../evidence/end-to-end-full2.json#L4593) |
| Jail doors crossed south | [1732](../evidence/end-to-end-full2.json#L1795-L1798) | [2321](../evidence/end-to-end-full2.json#L5166-L5169) |
| Cell entered | [1812](../evidence/end-to-end-full2.json#L1855) | [2389](../evidence/end-to-end-full2.json#L5229) |
| Dusty key ready | [1840](../evidence/end-to-end-full2.json#L1911) | [2419](../evidence/end-to-end-full2.json#L5284) |
| Jail doors crossed north | [1870](../evidence/end-to-end-full2.json#L1927) | [2440](../evidence/end-to-end-full2.json#L5300) |
| Raw eel ready | [2029](../evidence/end-to-end-full2.json#L2069) | [2573](../evidence/end-to-end-full2.json#L5433) |
| Cooked eel ready | [2353](../evidence/end-to-end-full2.json#L2416) | [2896](../evidence/end-to-end-full2.json#L5783) |
| Landed in Brimhaven | [3121](../evidence/end-to-end-full2.json#L3163) | [3711](../evidence/end-to-end-full2.json#L6588) |

Phoenix [finished Charlie’s dialogue](../evidence/end-to-end-full2.json#L3322), [waited at (2785,3185) from tick 3258](../evidence/end-to-end-full2.json#L3362) and [received SIGTERM there at 3891](../evidence/end-to-end-full2.json#L3377). Black Arm [equipped the disguise](../evidence/end-to-end-full2.json#L6128). The [travel step on this revision](https://github.com/notdiogenes/rs-sdk/blob/c30b2c49a2783842b1a965090f5ee5e331ea9085/control/tasks/quests/heroes-quest/gang-travel.ts#L373-L388) targeted the door tile (2811,3170). The walker [dispatched six open requests for 2626](../evidence/end-to-end-full2.json#L6629-L6649) from ticks 3753 to 3853. At 3874 [the controller reported no path from (2810,3170)](../evidence/end-to-end-full2.json#L6650-L6652).

The next test must stop travel on the approach tile, then let Grubor’s checkpoint handle the door. Both exchanges, the reward, the two saved completions and the safe rerun remain unverified in this run.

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
