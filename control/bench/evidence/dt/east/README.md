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

Use `priest-bucket`, `priest-food` or `priest-essence` with the same command. Each starts at Varrock East Bank without coins or equipment. The other two requirements are in the bank. The report checks the loadout immediately before speaking to King Roald, both essence loads, the journal and points, and Wolfbane on the surface through reload.

- [priest-bucket](priest-bucket.json) started on 8e4fbe47 with fifty banked rune essence and two sharks. The controller picked up a bucket at Catherby and retained it while withdrawing food. The tick 850 snapshot before speaking to Roald showed one bucket, two sharks and 23 unnoted essence. The second load was 27. The player returned to (3405, 3506) with one Wolfbane and one point, both retained at reload. The additional loadout checks and log digest were attached retrospectively to this receipt.

## Repeated losses

Run [the two loss fixtures](../../../dt-east-loss.py) in separate, private output directories. In Priest in Peril, one more essence is due and the character loses it twice during travel. On each recovery the script must hear a balance of one and withdraw exactly one banked replacement. In The Dig Site, the expert dialogue is interrupted before the reward. Each new life must recover a tablet from the cleared cave with no bank stock. The [common checks](../../../dt_loss.py) cover life changes and journal preflight. Both cases require the appropriate point gain and saved reward. These commands describe the test inputs. Only a linked receipt records an observed result.

```sh
python3 control/bench/dt-east-loss.py priest-in-peril "$(mktemp -d)/last-essence"
python3 control/bench/dt-east-loss.py the-dig-site "$(mktemp -d)/tablet"
```
