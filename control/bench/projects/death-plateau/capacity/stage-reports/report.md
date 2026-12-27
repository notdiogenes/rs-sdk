# Denulth with no spare slot

Both documents must be consumed, a single reward must be received and a second invocation on the actual completed save must preserve it. The targeted lockstep replay `full-report` passed on candidate `9c18375f` with campaign seed 228 and fixture seed 212652075522765. Total elapsed time was 72,899 ms. The separate `clean` variant in this supplement remains unrun. Fresh qualification credit is zero. [Results and checksums](../report/evidence/full-report/summary.json) · [Coverage](../report/evidence/full-report/coverage.json) · [Plan](../report/suite.json)

## I01 · Hand in from 28 occupied slots

The [fixture](../report/adapter.py) starts at (2896, 3528, 0) with the secret path scouted, equipment room unlocked and neither document handed in. The [Denulth dialogue](../../../../../../server/content/scripts/quests/quest_death/scripts/death_ig_commander.rs2) consumes the map and combination before queuing the [reward](../../../../../../server/content/scripts/quests/quest_death/scripts/quest_death.rs2). That order leaves space for the claws even with a full backpack.

The first invocation observed 28 occupied slots at tick 4 and the reward at tick 43. The map (3104) and combination (3102) were gone. The backpack held one set of steel claws (3097) and all 26 other slots were unchanged. No deposit, withdrawal or drop was dispatched. Attack increased from 998,458 to 1,073,458 at the local [XP rate](../../../../../../server/engine/src/util/WorldConfig.ts). All other skills were unchanged. [Entry, actions and handoff](../report/evidence/full-report/receipt.json)

## Q01 · Save, rerun and save again

The first reload at tick 4 retained one quest point, the completed journal, 27 occupied slots, the equipped iron chainbody and a bank containing three sharks and seven air runes. A separate invocation on that player observed `quest-already-complete` with zero gameplay actions. The check at tick 30 and the second reload at tick 5 retained the reward, bank, gear, XP and exact tile (2895, 3528, 0). The receipt contains both save hashes, both script exits and the per-invocation actions. [Receipt](../report/evidence/full-report/receipt.json) · [Rerun checks](../report/adapter.py)

This replay checks item and reward accounting across a normal logout. Interruptions during credit and timing-sensitive dialogue changes remain separate checks. [Clock guidance](../../../../../../docs/agents/lockstep.md) · [Main suite](../../suite.json)
