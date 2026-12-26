# Desert Treasure prerequisite bench

Run one case at a time from the repository root after installing the SDK and local game dependencies and building the engine. Use a new private output directory outside the checkout for each attempt.

```sh
python3 control/bench/dt-lockstep.py death-plateau ../dp-run --seed 216
```

The case definitions in [dt-lockstep.py](dt-lockstep.py) specify initial stock, skill levels, prerequisites and location. These are stocked simulation runs with 99 melee stats and Hitpoints. They earn zero fresh-world release passes. A pass requires a new journal, controller exit 0, a living player, the complete journal, the expected quest point increase and closed interfaces both before and after logout and reload. Keep the run directory private. It includes account configuration.

## Seed 216

| Quest | Observation | Result |
| --- | --- | --- |
| Death Plateau | First attempt left the reward open. After cleanup the journal was complete at tick 1594 and reload tick 5 with 1 point and both interfaces closed. | [Pass](evidence/dt/death-plateau.json) |
| Troll Stronghold | Could not confirm crossing the rocks at 2878,3622. | Retry pending |
| Tourist Trap | Failed to disengage after acquiring the key. | Retry pending |
| Temple of Ikov | 0 of 65 arrows. Seed the unset chest coordinate as -1 to match Player initialization. | Retry pending |
