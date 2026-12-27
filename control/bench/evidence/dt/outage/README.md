# Forced supply outages and recovery checks

These [local lockstep runs](../../../../../docs/agents/lockstep.md) use seed 216 with 99 Attack, Strength, Defence and Hitpoints. They earn zero fresh-world qualification passes. Use a new private directory outside the checkout. Run one case at a time from the repository root after setting up the local game.

```sh
out="$(mktemp -d)"
python3 control/bench/dt-outage.py tourist-trap "$out/tourist"
python3 control/bench/dt-outage.py temple-of-ikov "$out/ikov"
python3 control/bench/dt-outage.py waterfall-quest "$out/waterfall"
python3 control/bench/tourist-pass.py "$out/pass"
python3 control/bench/dt-repeat.py tourist-trap "$out/pass" "$out/repeat"
python3 control/bench/tourist-rolls.py "$out/rolls"
python3 control/bench/dt-repeat.py tourist-trap "$out/rolls" "$out/current"
python3 control/bench/tourist-reward-loss.py "$out/reward"
python3 control/bench/tourist-reward-loss.py --empty-bank "$out/reward-empty"
for case in lucien-loss armadyl-loss lucien-bank armadyl-bank staff-bank
do
    python3 control/bench/ikov-recovery.py "$case" "$out/$case"
done
```

The [shop fixture](../../../dt-outage.mjs) empties a single shop row and disables its restock in a disposable world. The [review](../../../dt-outage.py) requires a failed attempt at the empty row, an alternate purchase for exactly the missing quantity and an observed quest handoff. Tourist Trap and Waterfall start empty. Ikov uses the stocked bow fixture without its lit candle. Its tinderbox check is separate from the [earlier empty-account run](../empty/temple-of-ikov-shared.json).

The [loss fixture](../../../dt-loss.mjs) calls the engine's death procedure twice while the character is walking with a required item. The [review](../../../dt_loss.py) checks two life changes and three journal preflights in the same controller. [Tourist](../../../tourist-reward-loss.py) starts after returning Ana. [Ikov](../../../ikov-recovery.py) starts after paying Winelda. Bank cases check withdrawal without any injected death. All cases check journal completion, points, survival and closed interfaces again after reload.

The first [Tourist](tourist-stale.json) and [Ikov](ikov-stale.json) attempts stopped on stale observations. The [Irena checkpoint](tourist-irena.json) records only initial acceptance and the two skins filled with eight pours.

## What the receipts verify

| Run | Observed handoff |
| --- | --- |
| [Ikov tinderbox](temple-of-ikov.json) | Arhein had zero stock. Ardougne sold one tinderbox for one coin. The controller lit one candle before Lucien and carried the candle and pendant at the ladder. Winelda took all 20 roots once. Journal 7378 retained one point. |
| [Tourist blocked exit](tourist-pass-blocked.json) | After interacting on the south edge, the player moved off that edge and received “I can't reach that!” The controller stopped before the next bar withdrawal. |
| [Tourist full replay](tourist-trap.json) | With no initial items, equipment or coins, bought two empty skins and filled both in eight pours. The baker sold three cakes and the stall provided the remaining two. The character made five northward exits, smelted four bars in total and used four batches of ten feathers. After two Agility selections, journal 7379 retained two points. |
| [Tourist gate checkpoint](tourist-pass.json) | Started at the blocked exit with the plans, depleted bars and a stocked bank. The controller made two verified crossings to (3303, 3118), restocked bars and feathers, returned Ana and selected Agility twice. Journal 7379 retained two points. The [completed save](../repeat/tourist-trap.json) stayed unchanged on a second invocation and reload. |
| [Tourist repeated crafting losses](tourist-rolls.json) | After 13 lost bars, the next roll produced the tip. After 15 lost batches of ten feathers, the next roll produced the dart. The character returned Ana and retained both points. The [current completed save](../repeat/tourist-trap-current.json) remained unchanged. |
| [Tourist pass losses](tourist-reward-loss.json) | Two deaths on the way to Irena caused two complete inventory losses. Each time the controller withdrew one pass from storage. It selected Agility twice in one conversation and retained two points. |
| [Lucien pendant losses](lucien-loss.json) | Both deaths lost pendant 86 and four meals. Lucien replaced the pendant once per new life. Winelda accepted the earlier payment. The Guardian supplied pendant 87. The completed journal retained one point. |
| [Tourist empty-bank losses](tourist-reward-empty.json) | With no passes or coins in storage, the controller earned coins from citizens twice. Each life bought one pass for five coins. The controller took both Agility rewards and retained two points. |
| [Armadyl pendant losses](armadyl-loss.json) | The second death lost both pendants, shiny key 85 and four meals. Each recovery obtained both pendants once and crossed with Winelda without further roots. The character retained one point. |
| [Lucien pendant](lucien-bank.json), [Armadyl pendant](armadyl-bank.json) and [staff](staff-bank.json) in storage | Each resumed character recovered one required item without asking an NPC for a duplicate. Both endings retained one point. |

The [crafting fixture](../../../tourist-rolls.mjs) starts with 13 bars and 130 feathers after showing Al Shabim the plans. It forces only the first 13 rolls of each skill to fail. All later rolls are natural. The [review](../../../tourist-rolls.py) compares every controller-observed material change to the engine inventory, including both successful crafts. This case follows the removal of the twelve-roll cutoff. The earlier full outage used the prior roll limits.

The [first Ikov review](ikov-first-review.json) rejected the audit because the last periodic inventory sample before Lucien preceded ignition. The updated verifier checked the same audit hash using the resolver's confirmed count before Lucien plus an independent pack observation at tick 720 before climbing down at tick 763. Both reviews contain the original finish and reload observations.
