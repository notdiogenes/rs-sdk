# Deposit checkpoint

Return from the furnace carrying one steel bar, then verify the bank and bag deltas. The [controller](../../../tasks/falador-steel-cannonballs.ts) digest was `7388d97e0f4fae8721d8c4528cc0cca7e3d3eb293949f201990694c91c7b5f9b`. Fresh qualification remains pending.

## Clean controller run

The [fixture](../standard.py) used seed 89060451821285. One steel bar in the bank and an empty bag at tick 54. The reattached client and saved inventory agreed. [Run receipt](../evidence/clean-deposit.json) · [Clean tests](../test-reports/clean.md)

### Earlier failed verification

[Seed 251621586789085](../evidence/clean-deposit-before.json) reached the live handoff but failed the saved inventory comparison. The copied file still matched the original seed byte for byte. [The runner](../../../bench/script-project/local_game.py) now waits for advancing ticks on reattachment before it copies the checkpoint. The clean run above passed after that change.
