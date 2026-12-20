# Falador gameplay tests

Each result links to the campaign checksums, fixture inputs, observed actions and saved-state evidence.

- [A01 — Unsuccessful actions and retries](A01.md)
- [C01 — Death and recovery](C01.md)
- [H01 — Prior task stop and ownership](H01.md)
- [H02 — Delayed prior effect](H02.md)
- [I01 — Backpack capacity](I01.md)
- [I02 — Supply recovery](I02.md)
- [N01 — Location and plane](N01.md)
- [N02 — Movement recovery](N02.md)
- [R01 — Committed action interrupted before observation](R01.md)
- [R02 — Stale observations and client restarts](R02.md)
- [S01 — Work cycle and finish](S01.md)
- [clean — Clean controls](clean.md)

## Earlier diagnostics

- [Clean controls](clean.md) covers the furnace interactions, inventory changes and saved-state checks.
- [A01](A01.md) covers missing effects and rejected dispatches.
- [C01](C01.md) covers death and kit replacement.
- [S01](S01.md) covers production across trips and the completed-account rerun.

## [#216](https://github.com/notdiogenes/rs-sdk/issues/216) · Shared prerequisites

Use the [project setup](../README.md) in a packed checkout of [3d665c0c](https://github.com/notdiogenes/rs-sdk/commit/3d665c0c443050d7ee4237254626ac5000b5f013). The [Mining](../stage-reports/resolver-mining.md), [Smithing](../stage-reports/resolver-smithing.md) and [load](../stage-reports/load.md) reports cover [supply recovery](I02.md) and [journal resume](R02.md). The [replay records](../evidence/resolver-3d665c0c.json) include checksums and outcomes. Run these commands from the repository root. Each load replay should verify one fixture with zero fresh gate passes. The journal probe deliberately stops twice at the watchtower phase.

```sh
project=control/bench/projects/falador-steel-cannonballs
for case_name in fresh-mining tool-loss smithing-start; do
    python3 "$project/resolver_probe.py" "$case_name" || exit 1
done
python3 "$project/mould_resume.py" || exit 1
runs=$(mktemp -d)
for seed in 11090461084878 81237077989307; do
    python3 control/bench/script-project/main.py run "$project/suite.json" load "$runs/$seed" \
        --engine . --seed 216 --fixture-seed "$seed" || exit 1
done
```

## [#216](https://github.com/notdiogenes/rs-sdk/issues/216) · Smithing through level 35

Use the [project setup](../README.md) and [ce91f602](https://github.com/notdiogenes/rs-sdk/commit/ce91f602636cc78437fb93d9ef0502804c33fd55). The [Smithing report](../stage-reports/resolver-smithing.md) and [supply recovery cases](I02.md) link to the [saved results and input checksums](../evidence/smithing-35-0779052d.json). The level and material checks use the reloaded account. The game rolls each impurity, so the number of attempts can vary. These are diagnostic probes and earn zero fresh passes.

```sh
project=control/bench/projects/falador-steel-cannonballs
for scenario in through-35 replenish planned; do
    python3 "$project/smithing_35.py" "$scenario" || exit 1
done
for scenario in smithing-start cannonballs; do
    python3 "$project/resolver_probe.py" "$scenario" || exit 1
done
```

The first two requests must bank four cannonballs using the protected recipe. The separate trainer must stop at Smithing 35 and leave the recipe available. The last two commands recheck a partial bronze batch and casting from mixed stock.

## [#216](https://github.com/notdiogenes/rs-sdk/issues/216) · Four cannonballs from an empty bank

Use the [project setup](../README.md). This [diagnostic](mould-only.md) starts a disposable account at Falador East with one ammo mould in its backpack, Mining and Smithing 1, no equipment and an empty bank. Run the [usual cannonball task](../../../../tasks/make-cannonballs-falador.ts) twice through the [probe](../mould_only.py) with a logout and reload after each invocation.

```sh
python3 control/bench/projects/falador-steel-cannonballs/mould_only.py --tick-ms 100
```

Omit the flag for the standard 400 ms bench clock. The [checks](../mould_checks.py) inspect both saves and the action logs. A pass writes `checked.json` in the printed directory. The saved quantity, supplies and XP must be unchanged on the second request. Timings and iron losses can vary. This targeted replay earns no stage or pair credit.

## [#216](https://github.com/notdiogenes/rs-sdk/issues/216) · Registered providers

Both local runs started at Falador East Bank with 99 Attack, Strength, Defence and Hitpoints. The normal production controller chose the trainer, resumed production, logged out and reloaded. The linked results include the initial stock, saved items, skills, selected events and save hash.

| Request | Prerequisite and return | Verified bank after reload |
| --- | --- | --- |
| [One steel bar](../evidence/registered-steel.json) | Mining 14. The copper trainer targeted 15. Production mined the missing iron and used two banked coal. | One steel bar, one copper ore and the pickaxe |
| [Eight cannonballs](../evidence/registered-cannonballs.json) | Smithing 34. The trainer reserved one iron and smelted six bronze bars to reach 35. The controller cast the stocked steel bar, smelted one more and cast it. | Nine balls including one already banked, one mould, six bronze bars and three copper and tin ores each |

Use the [local setup](../README.md) and run from the repository root. The diagnostic used accelerated 100 ms ticks.

```sh
export PYTHONPATH=control/bench/projects/falador-steel-cannonballs
for goal in steel cannonballs; do
    python3 -c 'import sys, resolver_probe, local_game; local_game.TICK_MS = 100; resolver_probe.run(sys.argv[1])' "$goal" || exit 1
done
```

[Controller tests](../../../../tasks/resolve-activity.test.ts) simulate quest and training effects to check dispatch, interrupted work and protection of quest items. Dwarf Cannon resume was simulated. These checks do not qualify a gameplay campaign.

## Item acquisition handoffs

These [#216](https://github.com/notdiogenes/rs-sdk/issues/216) checks use [disposable worlds](../item_handoffs.py) at Falador East Bank with 99 Attack, Strength, Defence and Hitpoints and 100 ms ticks. The three production runs stop at the next verified load. The storage probe calls the same item resolver at the bank. Each result includes the starting stock and the observed inventory and bank after logout and reload.

| Request | Observed actions | Saved result |
| --- | --- | --- |
| [Two steel recipes](../evidence/acquire-ores.json) with one iron and one coal in the bank | Acquired one iron and three coal in one provider call | Two iron and four coal carried, pickaxe banked |
| [One mould during notes delivery](../evidence/acquire-replacement.json) | Received a free replacement from Nulodion without a purchase | One mould and one steel bar carried, notes banked |
| [One mould after Dwarf Cannon](../evidence/acquire-shop.json) | Bought one mould for one banked coin | One mould and one steel bar carried, bank empty |
| [Three banked coal and one carried mould](../evidence/acquire-storage.json) | One deposit, one withdrawal and no additional transfer on repeat | Three coal banked, one coal and one mould carried |

Use the [local setup](../README.md) and run only the cases affected by a change.

```sh
for goal in ores replacement shop storage; do
    python3 control/bench/projects/falador-steel-cannonballs/item_handoffs.py "$goal" || exit 1
done
```

The [focused tests](../../../../tasks/supply-items.test.ts) also cover closed and stale bank snapshots, partial gains, delayed bank counts, drained Mining and unverified provider replies. These checks do not qualify the full production campaign.

## Pickaxes and purchase funding

The [item planner](../../../../../sdk/item-requirements.ts) selects a usable pickaxe or a coin transfer from current stock. The [controller](../../../../tasks/item-providers.ts) rechecks the result before the parent continues. These checks use 99 Attack, Strength, Defence and Hitpoints and a 100 ms local tick. Each row links to the initial stock and reloaded result.

| Starting point | Observed action | After reload |
| --- | --- | --- |
| [Draynor bank, no tool](../evidence/inputs-pickaxe.json) | Picked up one bronze pickaxe at Lumbridge Castle. Two repeat requests were satisfied. | One carried pickaxe, empty bank |
| [Partial steel supplies](../evidence/inputs-ores.json) | Used the banked pickaxe and mined one iron and three coal | Two iron and four coal carried, pickaxe banked |
| [No coins after Dwarf Cannon](../evidence/inputs-unfunded.json) | Quoted one coin, requested one, earned three from a citizen and bought one mould | One mould and one bar carried, two coins banked |
| [One banked coin](../evidence/inputs-shop.json) | Withdrew one coin and purchased one mould without earning | One mould and one bar carried, empty bank |
| [Delivery notes carried](../evidence/inputs-replacement.json) | Obtained the mould without buying or earning | One mould and one bar carried, notes banked |
| [Split storage](../evidence/inputs-storage.json) | Deposited coal and withdrew a mould once each | Three coal banked, one coal and one mould carried |

The [provider tests](../../../../tasks/supply-items.test.ts) simulate Bob’s fallback with a seven-coin quote. Five carried coins and a two-coin reserve require a withdrawal of four. The [shop tests](../../../../tasks/shop-supply.test.ts) also check rejected quotes and the balance after a purchase. These checks end at the affected handoffs.

Use the [local setup](../README.md) and select the affected cases.

```sh
for goal in pickaxe ores unfunded shop replacement storage; do
    python3 control/bench/projects/falador-steel-cannonballs/item_handoffs.py "$goal" || exit 1
done
```

## Bronze stock and training

Both disposable worlds used the 99/99/99/99 baseline at 100 ms per tick. The [shared load calculation](../../../../../sdk/bronze.ts) distinguishes stored bars, a shortage after counting stored bars and smelts for training.

| Check | Observed handoff after reload |
| --- | --- |
| [Two bars requested, one banked](../evidence/bronze-stock.json) | Withdrew one copper and one tin. The existing bar stayed banked. A new bar was carried and Smithing gained 155 XP. |
| [Smithing 1 with eight copper and nine tin](../evidence/bronze-training.json) | The inserted trainer mined one copper and smelted one bar. Smithing reached level 2. Eight pairs and the pickaxe remained in the bag. |

From the repository root with the [local setup](../README.md), run either checkpoint.

```sh
cd control/bench/projects/falador-steel-cannonballs
python3 item_handoffs.py bronze
python3 -c 'import resolver_probe, local_game; local_game.TICK_MS=100; resolver_probe.run("smithing-start")'
```

## Resolver target handoffs

Both diagnostics used local clients at 100 ms per tick with 99 Attack, Strength, Defence and Hitpoints.

- [Mining](../evidence/mining-ten.json) started at level 1 with a bronze pickaxe and a gem. After reload, Mining was 12, the bank held three copper ore and the gem, and only the pickaxe remained in inventory.
- [Final cannonball batch](../evidence/last-batch.json) requested 1,000 from 996 banked with one steel bar, one coin, no mould and Dwarf Cannon complete. The controller bought one mould, cast once and banked 1,000. The repeat inspected the bank and closed the interface without further purchases or production.

Replay each checkpoint from this project directory.

```sh
python3 -c 'import resolver_probe, local_game; local_game.TICK_MS = 100; resolver_probe.run("mining-ten")'
python3 mould_only.py --last-batch --tick-ms 100
```
