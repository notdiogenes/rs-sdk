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
| Troll Stronghold | With Death Plateau seeded and a banked potion, Prayer reached 36. Protection confirmed. Journal complete and 1 → 2 points at tick 1600 and reload tick 6. This run at f1722bb predates the extra life check. | [Pass](evidence/dt/troll-stronghold.json) |
| Tourist Trap | Cleared slave dialogue. An unsuccessful prototype dart roll consumed ten feathers and left the tip. | Failed |
| Temple of Ikov | Setting the chest coordinate to -1 allowed 13/65 arrows. The walk to 2729,9850 failed repeatedly. | Failed |
| Waterfall Quest | Cleared Golrie and the tomb. Stopped at tick 2788 after repeated attempts to enter the Fishing Guild below 68 Fishing. | Failed |
| Priest in Peril | Rechecked the gates and both essence deliveries. Journal complete and 1 point at tick 1656 and reload tick 7. | [Pass](evidence/dt/priest-in-peril.json) |
| Digsite Quest | Returned the stamped letter. The automatic exam remained open. Recheck explicit dialogue dismissal. | Failed |

## Isolated replay

```sh
python3 control/bench/dt-lockstep.py ikov-chest ../ikov-probe --seed 216
```

The [probe](ikov-chest.ts) uses the production chest search with the second chest selected by the fixture. It requires an in-progress journal, 0 starting arrows, a positive gain, no point change and the same arrow count after reload. The first probe gained three arrows before logout timed out. The [replay with the normal temple exit](evidence/dt/ikov-chest.json) retained all three arrows at reload tick 8. Full quest completion is still open.

## Scope and provenance

The three new routes are development scripts for stocked bench accounts. They are excluded from Fleet Desk scheduling pending further tests. Supply acquisition from a fresh account, the Death Plateau to Troll Stronghold handoff, interrupted journal recovery and real-time qualification remain open.

The following routes adapt the [MIT-licensed](../tasks/quests/STUN-LICENSE.md) Stun Toolkit scripts at d57e22568948e060e876147d913d0ba5f10c0074 using the SDK quest adapter and shared bank, travel and dialogue helpers.

- [Waterfall Quest](https://github.com/TestingPurposes/rs-stun-toolkit/blob/d57e22568948e060e876147d913d0ba5f10c0074/overlay/server/webclient/headless/speedrun/legs/q-waterfall.ts)
- [Priest in Peril](https://github.com/TestingPurposes/rs-stun-toolkit/blob/d57e22568948e060e876147d913d0ba5f10c0074/overlay/server/webclient/headless/speedrun/legs/qp/morytania/q-priest-in-peril.ts)
- [Digsite Quest](https://github.com/TestingPurposes/rs-stun-toolkit/blob/d57e22568948e060e876147d913d0ba5f10c0074/overlay/server/webclient/headless/speedrun/legs/qp/south/q-the-digsite.ts)
