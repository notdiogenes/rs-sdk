# Velrak’s cell

## Banked jail key and dungeon doors

[Campaign 193, fixture 263514953842571](../evidence/eel-jail-in1.json#L7) passed on [c30b2c4](https://github.com/notdiogenes/rs-sdk/commit/c30b2c49a2783842b1a965090f5ee5e331ea9085). Black Arm started on the surface at (2885,3397) with the jail key in the bank. The [first withdrawal yielded zero keys](../evidence/eel-jail-in1.json#L331). The [retry acquired one](../evidence/eel-jail-in1.json#L334) on the same life.

The [earlier joint run](end-to-end.md) stopped north of these doors. This replay reached (2907,9700), [opened door 1519 at tick 483 and crossed south](../evidence/eel-jail-in1.json#L659-L666). It then [opened the cell and handed off to eel-key at tick 505](../evidence/eel-jail-in1.json#L676-L685). The [reload](../evidence/eel-jail-in1.json#L161) preserved J1, 55 points, one jail key, the feather, oily rod, bait, eight meals and equipped shield at (2931,9689,0).

This [I02 replay](../test-reports/I02.md) contributes zero fresh passes. The Jailer drop, return trip and joint completion require separate evidence.
