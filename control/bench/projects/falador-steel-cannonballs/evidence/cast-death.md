# C01 and I02 · Casting after losing the whole inventory

**Exploratory pass, 18 December 2026.** [Observed game frames and save checks](cast-death.json) show a single invocation of the [Falador task](../../../../tasks/falador-steel-cannonballs.ts) returning from Lumbridge, withdrawing banked replacements and casting four cannonballs. The controller exited successfully. No game action was sent while the player was dead.

## Setup

The disposable members world ran the packed engine and Bun Lite at 400 ms per tick. The seeded account had Smithing 35, one steel bar and one ammo mould at (2974, 3368, 0), a spare of each in the bank and nothing equipped. The local engine fixture applied a skull and invoked native death after the furnace accepted the first item interaction. The game handled death, inventory loss and respawn. The controller ran with a stop after the first verified cast.

## Observations

| Client tick | Life | Event |
| --- | --- | --- |
| 25 | 1 | Used the steel bar on furnace 2781. The server recorded the trigger at engine tick 86 on its own clock. |
| 28 | 1 | Hitpoints reached zero. The original steel and mould were still present. |
| 34 | 2 | Respawned at (3223, 3218, 0) with an empty inventory. |
| 273 and 275 | 2 | Requested the mould and bar at Falador East Bank. |
| 280 | 2 | Verified one mould and one bar in the bag and an empty bank. |
| 304 | 2 | Used the replacement bar on the furnace. |
| 324 | 2 | Verified four cannonballs, the retained mould and no steel bar. |

After logout and reload, the inventory and CRC-checked save still contained four cannonballs and one mould. The bank and worn inventory were empty. The tile remained (2974, 3370, 0).

## Scope

The [base revision](https://github.com/notdiogenes/rs-sdk/commit/4d10e78c6b1835c273a09eab07c905deb0ce945a) had local controller changes. The receipt records the exact controller SHA-256. This first observation predates the worn-tool fixture. It gives no campaign credit. The current full-loss case adds an equipped bronze pickaxe. Repeated deaths, partial loss, recovery without bank stock and paired transitions need their own evidence.
