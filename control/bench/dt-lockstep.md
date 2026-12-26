# Desert Treasure prerequisite bench

[Tracking issue #227](https://github.com/notdiogenes/rs-sdk/issues/227) · [Attempt summaries and raw audit SHA-256 checksums](evidence/dt/attempts.json)

Run one case at a time from the repository root after installing the SDK and local game dependencies and building the engine. Use a new private output directory outside the checkout for each attempt.

```sh
python3 control/bench/dt-lockstep.py death-plateau ../dp-run --seed 216
```

The case definitions in [dt-lockstep.py](dt-lockstep.py) specify initial stock, skill levels, prerequisites and location. These are stocked simulation runs with 99 melee stats and Hitpoints. They earn zero fresh-world release passes. A full quest pass requires a new journal, controller exit 0, a living player, the complete journal, the expected quest point increase and closed interfaces both before and after logout and reload. Keep the run directory private. It includes account configuration.

## Seed 216

| Quest | Observation | Result |
| --- | --- | --- |
| Death Plateau | First attempt left the reward open. After cleanup the journal was complete at tick 1594 and reload tick 5 with 1 point and both interfaces closed. | [Pass](evidence/dt/death-plateau.json) |
| Troll Stronghold | Rocks cleared on retry. Potion restored Prayer to 36, then Protect from Melee timed out. | Failed |
| Tourist Trap | Camp entry confirmed. Combat state persisted before slave dialogue. | Failed |
| Temple of Ikov | Setting the chest coordinate to -1 allowed 13/65 arrows. The walk to 2729,9850 failed repeatedly. | Failed |
| Waterfall Quest | Reached Golrie’s door with the key. The walker opened the locked door before the key interaction. | Failed |
| Priest in Peril | Reached the cellar. The guardian did not appear in the first arrival snapshot. | Failed |
| Digsite Quest | Returned the stamped letter. The examiner immediately presented a question without a correct answer. | Failed |

## Isolated replay

```sh
python3 control/bench/dt-lockstep.py ikov-chest ../ikov-probe --seed 216
```

The [probe](ikov-chest.ts) uses the production chest search with the second chest selected by the fixture. It requires an in-progress journal, 0 starting arrows, a positive gain, no point change and the same arrow count after reload. The first probe gained three arrows before logout timed out. The next probe includes the normal temple exit.

## Scope and provenance

The three new routes are development scripts for stocked bench accounts. They are excluded from Fleet Desk scheduling pending further tests. Supply acquisition from a fresh account, the Death Plateau to Troll Stronghold handoff, interrupted journal recovery and real-time qualification remain open.

The following routes adapt the [MIT-licensed](../tasks/quests/STUN-LICENSE.md) Stun Toolkit scripts at d57e22568948e060e876147d913d0ba5f10c0074 using the SDK quest adapter and shared bank, travel and dialogue helpers.

- [Waterfall Quest](https://github.com/TestingPurposes/rs-stun-toolkit/blob/d57e22568948e060e876147d913d0ba5f10c0074/overlay/server/webclient/headless/speedrun/legs/q-waterfall.ts)
- [Priest in Peril](https://github.com/TestingPurposes/rs-stun-toolkit/blob/d57e22568948e060e876147d913d0ba5f10c0074/overlay/server/webclient/headless/speedrun/legs/qp/morytania/q-priest-in-peril.ts)
- [Digsite Quest](https://github.com/TestingPurposes/rs-stun-toolkit/blob/d57e22568948e060e876147d913d0ba5f10c0074/overlay/server/webclient/headless/speedrun/legs/qp/south/q-the-digsite.ts)
