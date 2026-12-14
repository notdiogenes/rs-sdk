# Eel Entry

## Issue 201 · Seeded handoffs

The normal controller crosses ladder 1759 and prison door 2143. The restart fixture seeds below the ladder, with the Dragonfire shield worn and the oily rod, bait, fire feather and eight lobsters held. The two single-death empty-bank fixtures seed at the surface ladder and exercise native loss, respawn and the handoff into the established food recovery. [Stage and pair status](https://github.com/notdiogenes/rs-sdk/issues/201#stage-and-pair-status) · [Fixture definitions](../dungeon_cases.py) · [Eel Oil recovery receipts](eel-oil.md#seeded-empty-bank-recovery-handoff)

### Below-ladder restart

The controller began at `(2885, 9797, 0)`, reached the legal approach tile `(2888, 9831, 0)` and stopped before dispatching door 2143 at tick 42. The next invocation resumed at tick 47 and reloaded at `(2889, 9831, 0)`. Neither invocation dispatched the ladder. The save retained J1, 55 quest points, all eight meals, the worn shield and the entry supplies. The focused replay took 40.436 seconds and earned zero fresh qualification credit. [Receipt, campaign 193 and fixture seed `73079799645732`](../evidence/eel-entry-201-below-ladder-restart.json) · [Published source tree](https://github.com/notdiogenes/rs-sdk/commit/bddb2ac5f08d91069f031c17111713a9b8d16527)
