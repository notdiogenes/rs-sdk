# Falador delayed-effect diagnostics

All four independent gameplay checks passed on [db5e812](https://github.com/notdiogenes/rs-sdk/commit/db5e8124fbbca1ea4cee8b3a73c6d8792f77e9e7). Each used a separate local world and the normal controller. These diagnostics carry zero campaign credit. [Results and hashes](late-effects.json)

| Case | Dispatch tick | Observed fault | Handoff tick | After save and reload |
| --- | --- | --- | --- | --- |
| `furnace-steel` | 13 | Wait expired at 12,001 ms, release at 44 | 44 | 1 bar, 1 iron and 2 coal in bag |
| `furnace-cast` | 10 | Wait expired at 12,002 ms, release at 41 | 41 | 4 balls, 1 bar and 1 mould in bag |
| `deposit-steel` | 17 | Transfer confirmed at 20, reply withheld | 21 | 1 bar banked, both ore supplies untouched |
| `deposit-cast` | 17 | Transfer confirmed at 20, reply withheld | 23 | 4 balls and knife banked, bar and mould untouched |

The [SDK preload](../late-effect.ts) held incoming furnace frames until the normal observation deadline expired, then released the buffered messages in order. Each controller consumed one of two available recipes. [Recorded effects](late-effects.json)

For deposits, the [preload](../late-effect.ts) allowed the real bank transfer to complete and checked both the bag decrease and bank increase. It then reported a timeout to the controller in place of the successful method return. The SDK transport had already acknowledged the request. The controller reconciled the transfer once without withdrawing the next batch. The cannonball case also verified cleanup of a knife after the lost reply. [Bank observations](late-effects.json)

Replay from a packed repository with the [standalone launcher](../late_effect.py). Substitute the desired case name and use a new output directory for each attempt.

```sh
python3 control/bench/projects/falador-steel-cannonballs/late_effect.py furnace-steel --output ../results/furnace-steel
```
