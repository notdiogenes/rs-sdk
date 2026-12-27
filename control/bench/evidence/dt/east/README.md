# Eastern quest checkpoint simulations

From the repository root with the [local game packed](../../../../../docs/agents/quest-development.md#bring-up-a-playable-local-account), run a case and inspect its result.

```sh
out="$(mktemp -d)/dig-tied"
python3 control/bench/dt-east.py dig-tied "$out" --seed 216
cat "$out/result.json"
```

The runner uses the [standard launch and reload checks](../../../dt-lockstep.py) and validates inventory and route events in [the case report](../../../dt-east.py). Each run has its own output directory. Keep raw accounts, saves and logs private. All rows are lockstep simulations with zero qualification credit.

## The Dig Site · #234

Both cases start with the permit and only the private winch tied. [Quest flags](../../../../../server/content/scripts/quests/quest_itexam/configs/quest_itexam.constant) and [winch scripts](../../../../../server/content/scripts/quests/quest_itexam/scripts/area_digsite.rs2) define the two shafts.

- [dig-mix](dig-mix.json) started on 432acb62 with no backpack items. The controller retrieved the unfinished mixture and ground charcoal, reused the banked tinderbox and withdrew one rope for the public winch. Journal 7354 completed at tick 728 and reloaded at tick 4 with two points and two gold bars.
- [dig-tied before correction](dig-tied-before.json) started with one carried rope, banked items 703, 704 and 590, and no powder. Using the rope on the already tied private winch sent the character to the public shaft. The controller stopped at (3365, 9829) with no route to (3352, 9820). The private worker remained out of reach.
- [dig-tied after correction](dig-tied.json) used the same seed and starting state. Operating winch 2351 reached the private worker and recovered the key. The controller used the carried rope once, on winch 2350, and returned the tablet. Two gold bars and two points persisted at reload tick 5 after completion at tick 611.

The first two receipts retain the original launch inputs from the base runner. The case names and additional checks were attached from the retained logs.

## Priest in Peril · #233

Use `priest-bucket`, `priest-food` or `priest-essence` with the same command. Each starts at Varrock East Bank without coins or equipment. The other two requirements are in the bank. The report checks the prepared kit before speaking to King Roald, both essence loads, the journal and points, and Wolfbane on the surface through reload.

- [priest-bucket](priest-bucket.json) started on 8e4fbe47 with fifty banked rune essence and two sharks. The controller picked up a bucket at Catherby and retained it while withdrawing food. The tick 850 snapshot before speaking to Roald showed one bucket, two sharks and 23 unnoted essence. The second load was 27. The player returned to (3405, 3506) with one Wolfbane and one point, both retained at reload. The additional loadout checks and log digest were attached retrospectively to this receipt.
- [priest-essence](priest-essence.json) completed Rune Mysteries and mined exactly fifty essence. The player took 23 and then 27 and reached the surface with one Wolfbane and two points at tick 4117. Both journals, points and reward persisted at reload tick 6. The controller exited 0. **The original report failed** because its last periodic snapshot before Roald was tick 2429, before the first withdrawal. The saved receipt retains that error. The separate `auditReview` checks the actual `quest-loadout-ready` event between withdrawal and dialogue against the original log digest. It confirms 23 unnoted essence, two sharks and one bucket before the tick 2500 conversation. This run predates the cell repair. Repeat the full case on the pinned candidate before qualification.

### Drezel beside the bed

[priest-food before correction](priest-food-before.json) began without meals or coins. The controller verified 102 coins against the 101-coin target, bought two cakes for 101, kept the bucket, and withdrew exactly 23 unnoted essence. The quest **failed** at tick 3363 when the approach to Drezel targeted (3417, 3491) on floor 2. [Map m53_54](../../../../../server/content/maps/m53_54.jm2) places [bed 423](../../../../../server/content/pack/loc.pack) there. A correct purchase does not establish quest completion.

Use `priest-cell` in the command above to reproduce this position after the unlock. The [engine fixture](../../../priest-cell.mjs) holds Drezel at (3416, 3491) while the ordinary controller brings the murky water, blesses the coffin and returns to speak to him. The case requires both approaches on (3416, 3490), one 27-essence refill, Wolfbane and one point saved on the surface. The fresh `priest-food` case keeps natural NPC movement.

[priest-cell after correction](priest-cell.json) confirmed both approaches to Drezel at ticks 14 and 64 and one refill of 27. The controller left the mausoleum with Wolfbane and one point at tick 712. Both persisted on the surface after reload at tick 7. This replay begins at the unlocked cell.

[priest-food after correction](priest-food.json) started with banked essence and bucket, no food and no coins. The player earned 102 coins, bought two cakes for 101 and brought both, the bucket and 23 unnoted essence to King Roald at tick 2305. After a second withdrawal of 27, journal 8115 completed at tick 4037. Wolfbane and one point persisted on the surface at reload tick 8. The receipt records the launch hashes. The controller SHA-256 begins `cd6db623be68b8`. The report driver at launch began `8525c1f6864a17`, before the parser refactor. Rechecking the same audit with the refactored driver produced the same proof.

### Partial delivery

[The partial delivery](priest-delivery.json) used the [pinned controller](https://github.com/notdiogenes/rs-sdk/blob/aae09b773b5eb557758154a9340953299305fba1/control/tasks/quests/priest-in-peril.ts). The input hashes matched the candidate. Drezel confirmed 27 remaining. The audit showed one request for 27, one load of 27 and one hand-in to Drezel, with no mining. Journal 8115, one point and Wolfbane persisted at (3405, 3506, 0) from tick 494 through reload tick 7.

```sh
python3 control/bench/dt-lockstep.py priest-delivery "$(mktemp -d)/partial" --seed 216
```

## Repeated losses

Run [the two loss fixtures](../../../dt-east-loss.py) in separate, private output directories. In Priest in Peril, one more essence is due and the character loses it twice during travel. On each recovery the script must hear a balance of one and withdraw exactly one banked replacement. The only hand-in should come on the third life. In The Dig Site, the expert dialogue is interrupted before the reward. Each new life must recover a tablet at (3374, 9747) in the cleared cave with no bank stock. The check requires three delivery attempts to the expert. The [common checks](../../../dt_loss.py) cover life changes and journal preflight. Both cases require the appropriate point gain and saved reward. These commands describe the test inputs. Only a linked receipt records an observed result.

```sh
python3 control/bench/dt-east-loss.py priest-in-peril "$(mktemp -d)/last-essence"
python3 control/bench/dt-east-loss.py the-dig-site "$(mktemp -d)/tablet"
```

[Dig Site tablet loss](dig-loss.json) interrupted the expert dialogue at ticks 13 and 313. Each time the character lost the sole tablet and resumed with an empty backpack and no equipment, at ticks 21 and 321. Each life recovered one tablet at (3374, 9747). The third hand-in began at tick 598. Journal 7354, two points and two gold bars persisted from tick 638 through reload tick 7.

[Priest in Peril final essence loss](priest-loss.json) interrupted walks at ticks 11 and 532 with the last essence in the backpack. After respawning at ticks 19 and 540, the controller asked Drezel, heard one remaining, requested one from the bank and confirmed one carried each time. The only delivery began at tick 1249. Journal 8115, one point and Wolfbane persisted on the surface from tick 1338 through reload tick 4.

### Matched Priest runs

The [empty replay](priest-pinned.json) and [27 remaining](priest-delivery.json) used the [same controller and local engine inputs](https://github.com/notdiogenes/rs-sdk/tree/aae09b773b5eb557758154a9340953299305fba1). The launch and finish checks covered the SDK, task tree, server, script-project runner and both DT entry scripts. Both runs used seed 216 in simulation and earn zero qualification credit.

The empty start unlocked Rune Mysteries and sourced 50 essence, a bucket and two cakes. The loadout observations recorded 23 essence with the bucket and two cakes, then 27 essence. At tick 6783 and reload 8 both journals were complete with two points, one Wolfbane and a surface landing at (3405, 3506). The partial case used the 27 banked essence and retained one point and Wolfbane at 494 and reload 7.

Run the empty case with `python3 control/bench/dt-empty.py priest-in-peril "$(mktemp -d)/empty" --seed 216`.

[Partial chemistry kit loss](dig-partial.json) retained three sharks. The [first audit](dig-partial-before.json) rejected a failed walk during cancellation. The [next replay](dig-partial-route.json) stopped when the route planner was unavailable before the expert hand-in. After early cancellation and a guarded pre-dispatch retry, the original strict audit passed. The controller completed the banked mixture, used one rope on the public shaft, returned the tablet and retained two points and two gold bars at tick 948 and reload 7. The replay did not require a planner retry. The retry and ambiguous-dispatch paths have [focused tests](../../../../tasks/quests/route-actions.test.ts).

Run `python3 control/bench/dig-permit-loss.py "$(mktemp -d)/partial"`.
