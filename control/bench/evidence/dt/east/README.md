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

The first two receipts retain the original launch inputs from the base runner. The case names and additional checks were attached from the retained logs.
