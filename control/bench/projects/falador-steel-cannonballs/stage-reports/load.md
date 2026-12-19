# Load checkpoint

Start at Falador East Bank with one complete steel recipe banked. Verify exact withdrawals and an empty bank. The [controller](../../../tasks/falador-steel-cannonballs.ts) digest was `7388d97e0f4fae8721d8c4528cc0cca7e3d3eb293949f201990694c91c7b5f9b`. Fresh qualification remains pending.

## Clean controller run

The [fixture](../standard.py) used seed 195715915112728. One iron ore and two coal in the bag, with the bank empty at tick 24. The reattached client and saved inventory agreed. [Run receipt](../evidence/clean-load.json) · [Clean tests](../test-reports/clean.md)

### Earlier failed verification

[Seed 254535107808747](../evidence/clean-load-before.json) reached the live handoff but failed the saved inventory comparison. The copied file still matched the original seed byte for byte. [The runner](../../../bench/script-project/local_game.py) now waits for advancing ticks on reattachment before it copies the checkpoint. The clean run above passed after that change.
