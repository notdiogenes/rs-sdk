# Godric rescue checkpoint

**Planned diagnostics only.** The standalone cases have no engine receipts. The primary [Troll Stronghold suite](../suite.json) retains its own coverage decisions. The [standalone plan](suite.json) leaves applicability unresolved and blocks an unfiltered run. [Issue #229](https://github.com/notdiogenes/rs-sdk/issues/229) · [Development rules](../../../../../docs/agents/lockstep.md#choose-the-clock)

## Cases

All three cases call the [primary pair seed](../adapter.py) for the prison at (2852, 10105, 0). The seed includes ten sharks, equipped melee gear, an empty bank and quest variables 314=80, 315=8, 317=30, 318=28. Filtered seed 216 reproduces the [archived pair fixture seed](../evidence/godric--dunstan/216/001-fight-twig.json). [Plan tests](test_godric.py)

| Case | Entry and required observation |
| --- | --- |
| [clean](suite.json) | Start with one key. Reject attacks and pickups. [Checks](adapter.py) |
| [fight-twig](suite.json) | Start with Thieving 1 and no key. Observe attacks on one Twig index, zero HP, pickup of 3136, then one held key. [Previous pair sequence](../evidence/godric--dunstan/216/key-sequence.json) |
| [after-debit](suite.json) | Start with one key. Interrupt on the first observed open dialogue after the key disappears, then log out and reload that save. Relaunch the same production entry and only allow journal actions through the return phase. [Observer](boundary.mjs) · [Restart checks](adapter.py) |

The [server](../../../../../server/content/scripts/quests/quest_troll/scripts/quest_troll.rs2) commits the rescue before deleting the key and starting the dialogue. The [observer](boundary.mjs) stops at the [controller's return phase](../../../../tasks/quests/troll-stronghold.ts) before travel. The [adapter](adapter.py) requires one unlock of 3767, one debit, the rescued journal checkpoint and a settled landing at (2832, 10078, 0). It requires one quest point, all ten sharks, the original gear, an empty bank and 317=40 in the save, with 314, 315 and 318 unchanged. Any food use fails this exact-stock control. The [runner](../../../script-project/local_game.py) performs the final logout and reload.

## Reproduction

The [offline tests](test_godric.py) use synthetic boundary observations and minimal save prefixes. They check the assertion contract only.

```sh
python3 -B control/bench/projects/troll-stronghold/godric/test_godric.py
node --check control/bench/projects/troll-stronghold/godric/boundary.mjs
```

Run one selected [case](suite.json) at a time from the pinned candidate with a prepared private engine. Select `clean`, `fight-twig` or `after-debit`. [Runner](../../../script-project/main.py)

```sh
case_id=clean
python3 -B control/bench/script-project/main.py run \
  control/bench/projects/troll-stronghold/godric/suite.json godric \
  "$(mktemp -d)/godric" --engine . --lockstep --case "$case_id" --seed 216
```

Record actual stops, reloads and any discrepancies before updating [the issue](https://github.com/notdiogenes/rs-sdk/issues/229). The restart diagnostic needs explicit evidence that the pending-dialogue logout and second invocation both succeeded. [Restart checks](adapter.py)
