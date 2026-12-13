# Preflight — eligibility before speaking to Achietties

<!-- campaign preflight-p17 -->
## Preflight · p17

**Fresh gate passed.** Ten eligible accounts passed. The controller refused one account with 54 points and four accounts missing one prerequisite quest each. All 15 used distinct seeds, dispatched no gameplay actions and reloaded from new saves with valid checksums.

[P17 receipts](../evidence/preflight-p17.json) · [controller and bench `cea7495d`](https://github.com/notdiogenes/rs-sdk/commit/cea7495d8c9d946b9b40d667688979291b66f3cf) · campaign `213396724841553` · Bun 1.3.14 · 400 ms ticks.

Stage checksum `59a3c6861f14951dd2821736aa604560eb7b7aa880f1a629a0150eae0224761e`. Each controller trace contains 14 SDK methods.

[Eligibility check](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/control/tasks/quests/heroes-quest.ts#L16-L49) · [Test and action checks](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/control/bench/projects/heroes-quest/adapter.py#L149-L185) · [Stale frame setup](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/control/bench/projects/heroes-quest/stale.ts)

The [P16 receipts](../evidence/preflight-p16.json) retain the earlier stage checksum. P17 used 15 different seeds. The two full backpacks with stale readings appear under both I01 and R02 and count once each toward the gate. [P17 receipts](../evidence/preflight-p17.json)

### [clean](../test-reports/clean.md)

Start with all four prerequisite quests complete and exactly 55 points. Confirm both gangs can apply without changing the journal or inventory.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| clean · black-arm | [6972097727005](../evidence/preflight-p17.json#L112) | 14.916 | Eligible at tick 8. Reload preserved J0, 55 points and 0 occupied slots. |
| clean · phoenix | [49478052412076](../evidence/preflight-p17.json#L371) | 16.883 | Eligible at tick 9. Reload preserved J0, 55 points and 0 occupied slots. |

### [I01](../test-reports/I01.md)

Fill all 28 slots before login. Check that eligibility leaves every item in place, including when the first reading is stale.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| pack-full · phoenix | [95233795399255](../evidence/preflight-p17.json#L35) | 16.212 | Eligible at tick 8. Reload preserved J0, 55 points and 28 occupied slots. |
| pack-full · black-arm | [83736889005425](../evidence/preflight-p17.json#L162) | 15.93 | Eligible at tick 9. Reload preserved J0, 55 points and 28 occupied slots. |
| stale-full · black-arm | [93075048344202](../evidence/preflight-p17.json#L265) | 16.096 | Ignored the stale reading at tick 8. Eligible at tick 9. Reload preserved J0, 55 points and 28 occupied slots. |
| stale-full · phoenix | [154977125762514](../evidence/preflight-p17.json#L292) | 16.831 | Ignored the stale reading at tick 10. Eligible at tick 11. Reload preserved J0, 55 points and 28 occupied slots. |

### [Q01](../test-reports/Q01.md)

Test both gangs at the 55-point threshold. Withhold one point or one prerequisite quest at a time and check that the controller stops before acting.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| gang-threshold · black-arm | [57188607433104](../evidence/preflight-p17.json#L9) | 19.874 | Eligible at tick 11. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-points · black-arm | [192574306508084](../evidence/preflight-p17.json#L86) | 15.025 | Refused at tick 9 for missing one quest point. Reload preserved J0, 54 points and 0 occupied slots. |
| missing-merlin · phoenix | [51654973235018](../evidence/preflight-p17.json#L136) | 14.988 | Refused at tick 9 for missing Merlin’s Crystal. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-lost-city · black-arm | [161332586739565](../evidence/preflight-p17.json#L187) | 15.51 | Refused at tick 9 for missing Lost City. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-dragon · black-arm | [126498686029024](../evidence/preflight-p17.json#L213) | 16.299 | Refused at tick 8 for missing Dragon Slayer. Reload preserved J0, 55 points and 0 occupied slots. |
| gang-threshold · phoenix | [26291187975881](../evidence/preflight-p17.json#L239) | 13.908 | Eligible at tick 9. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-shield · phoenix | [75297140225976](../evidence/preflight-p17.json#L319) | 16.215 | Refused at tick 9 for missing Shield of Arrav. Reload preserved J0, 55 points and 0 occupied slots. |

### [R02](../test-reports/R02.md)

Present a three-second-old reading with an empty or full backpack. Require a later tick before the controller decides eligibility.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| stale · black-arm | [14408347345975](../evidence/preflight-p17.json#L60) | 15.488 | Ignored the stale reading at tick 8. Eligible at tick 9. Reload preserved J0, 55 points and 0 occupied slots. |
| stale-full · black-arm | [93075048344202](../evidence/preflight-p17.json#L265) | 16.096 | Ignored the stale reading at tick 8. Eligible at tick 9. Reload preserved J0, 55 points and 28 occupied slots. |
| stale-full · phoenix | [154977125762514](../evidence/preflight-p17.json#L292) | 16.831 | Ignored the stale reading at tick 10. Eligible at tick 11. Reload preserved J0, 55 points and 28 occupied slots. |
| stale · phoenix | [102561471877555](../evidence/preflight-p17.json#L345) | 14.78 | Ignored the stale reading at tick 7. Eligible at tick 8. Reload preserved J0, 55 points and 0 occupied slots. |
<!-- end preflight-p17 -->

<!-- campaign preflight-p16 -->
## Preflight · p16

**Fresh gate passed.** Ten eligible accounts passed. Five accounts each lacked one prerequisite and stopped before acting. All 15 used distinct seeds, dispatched no gameplay actions and reloaded from new saves with valid checksums.

[P16 receipts](../evidence/preflight-p16.json) · [controller and bench `dcf0a65d`](https://github.com/notdiogenes/rs-sdk/commit/dcf0a65d6321bfe019f678d99469b027dd5c7935) · campaign `2875991903761` · Bun 1.3.14 · 400 ms ticks.

Stage checksum `5ab902869df40a1fba48ea6235800cd11981e05c375895688cd74b7f39ac843b`. Each controller trace contains 14 SDK methods.

[Eligibility check](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/tasks/quests/heroes-quest.ts#L16-L49) · [Test and action checks](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/bench/projects/heroes-quest/adapter.py#L149-L185) · [Stale frame setup](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/bench/projects/heroes-quest/stale.ts)

P16 used new seeds on the same preflight inputs as [P15](../evidence/preflight-p15.json). The [successful replay](../evidence/preflight-p15-replay.json) of the earlier Lite startup failure earned no fresh credit.

### [clean](../test-reports/clean.md)

Start with all four prerequisite quests complete and exactly 55 points. Confirm both gangs can apply without changing the journal or inventory.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| clean · black-arm | [196018115392362](../evidence/preflight-p16.json#L34) | 15.537 | Eligible at tick 10. Reload preserved J0, 55 points and 0 occupied slots. |
| clean · phoenix | [185596145945259](../evidence/preflight-p16.json#L136) | 16.286 | Eligible at tick 9. Reload preserved J0, 55 points and 0 occupied slots. |

### [I01](../test-reports/I01.md)

Fill all 28 slots before login. Check that eligibility leaves every item in place, including when the first reading is stale.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| pack-full · black-arm | [219193646600778](../evidence/preflight-p16.json#L9) | 15.775 | Eligible at tick 10. Reload preserved J0, 55 points and 28 occupied slots. |
| stale-full · phoenix | [38875583428775](../evidence/preflight-p16.json#L160) | 15.649 | Ignored the stale reading at tick 9. Eligible at tick 10. Reload preserved J0, 55 points and 28 occupied slots. |
| stale-full · black-arm | [150356223088745](../evidence/preflight-p16.json#L239) | 16.002 | Ignored the stale reading at tick 9. Eligible at tick 10. Reload preserved J0, 55 points and 28 occupied slots. |
| pack-full · phoenix | [260025813614453](../evidence/preflight-p16.json#L292) | 15.11 | Eligible at tick 8. Reload preserved J0, 55 points and 28 occupied slots. |

### [Q01](../test-reports/Q01.md)

Test both gangs at the 55-point threshold. Withhold one point or one prerequisite quest at a time and check that the controller stops before acting.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| missing-shield · phoenix | [253013586735898](../evidence/preflight-p16.json#L58) | 14.444 | Refused at tick 8 for missing Shield of Arrav. Reload preserved J0, 55 points and 0 occupied slots. |
| gang-threshold · phoenix | [21863756566639](../evidence/preflight-p16.json#L84) | 15.255 | Eligible at tick 8. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-points · black-arm | [19817312583579](../evidence/preflight-p16.json#L110) | 15.094 | Refused at tick 8 for missing one quest point. Reload preserved J0, 54 points and 0 occupied slots. |
| gang-threshold · black-arm | [168448248960100](../evidence/preflight-p16.json#L187) | 17.694 | Eligible at tick 11. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-dragon · black-arm | [219610960067772](../evidence/preflight-p16.json#L266) | 15.75 | Refused at tick 10 for missing Dragon Slayer. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-merlin · phoenix | [89499779903063](../evidence/preflight-p16.json#L343) | 15.916 | Refused at tick 10 for missing Merlin’s Crystal. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-lost-city · black-arm | [87411428510161](../evidence/preflight-p16.json#L369) | 14.905 | Refused at tick 9 for missing Lost City. Reload preserved J0, 55 points and 0 occupied slots. |

### [R02](../test-reports/R02.md)

Present a three-second-old reading with an empty or full backpack. Require a later tick before the controller decides eligibility.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| stale-full · phoenix | [38875583428775](../evidence/preflight-p16.json#L160) | 15.649 | Ignored the stale reading at tick 9. Eligible at tick 10. Reload preserved J0, 55 points and 28 occupied slots. |
| stale · phoenix | [8132356008881](../evidence/preflight-p16.json#L213) | 17.506 | Ignored the stale reading at tick 9. Eligible at tick 10. Reload preserved J0, 55 points and 0 occupied slots. |
| stale-full · black-arm | [150356223088745](../evidence/preflight-p16.json#L239) | 16.002 | Ignored the stale reading at tick 9. Eligible at tick 10. Reload preserved J0, 55 points and 28 occupied slots. |
| stale · black-arm | [90763024399245](../evidence/preflight-p16.json#L317) | 17.012 | Ignored the stale reading at tick 8. Eligible at tick 9. Reload preserved J0, 55 points and 0 occupied slots. |
<!-- end preflight-p16 -->

<!-- campaign preflight-p15-replay -->
## Preflight · p15 replay

**Diagnostic replay passed.** The [failed Black Arm case](../evidence/preflight-p15.json#L318) ran again on the same seed and inputs. It passed the eligibility check and reload without dispatching a gameplay action. P15 still has a failed gate. The replay earned zero fresh passes.

[P15 replay receipts](../evidence/preflight-p15-replay.json) · [controller and bench `e87f077c`](https://github.com/notdiogenes/rs-sdk/commit/e87f077c2ef4d10dc4217eebcaa23266c017df2f) · campaign `248166677637124` · Bun 1.3.14 · 400 ms ticks.

Stage checksum `5ab902869df40a1fba48ea6235800cd11981e05c375895688cd74b7f39ac843b`. Each controller trace contains 14 SDK methods.

### [Q01](../test-reports/Q01.md)

Repeat the Black Arm eligibility check with 55 points and all four prerequisites complete, using the original fixture seed.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| gang-threshold · black-arm | [9245105198906](../evidence/preflight-p15-replay.json#L9) | 16.462 | Eligible at tick 9. Reload preserved J0, 55 points and 0 occupied slots. |
<!-- end preflight-p15-replay -->

<!-- campaign preflight-p15 -->
## Preflight · p15

**Fresh gate failed.** 9 eligible accounts passed. The controller refused 5 ineligible accounts as expected. Lite did not produce advancing ticks for the Black Arm threshold case. The controller never started for that account. The other 14 accounts reloaded successfully with no gameplay actions. This campaign earned zero fresh passes.

[P15 receipts](../evidence/preflight-p15.json) · [controller and bench `e87f077c`](https://github.com/notdiogenes/rs-sdk/commit/e87f077c2ef4d10dc4217eebcaa23266c017df2f) · campaign `248166677637124` · Bun 1.3.14 · 400 ms ticks.

Stage checksum `5ab902869df40a1fba48ea6235800cd11981e05c375895688cd74b7f39ac843b`. Each controller trace contains 14 SDK methods.

### [clean](../test-reports/clean.md)

Start with all four prerequisite quests complete and exactly 55 points. Confirm both gangs can apply without changing the journal or inventory.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| clean · phoenix | [89023474383196](../evidence/preflight-p15.json#L165) | 16.785 | Eligible at tick 9. Reload preserved J0, 55 points and 0 occupied slots. |
| clean · black-arm | [64445478896497](../evidence/preflight-p15.json#L324) | 18.453 | Eligible at tick 8. Reload preserved J0, 55 points and 0 occupied slots. |

### [I01](../test-reports/I01.md)

Fill all 28 slots before login. Check that eligibility leaves every item in place, including when the first reading is stale.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| pack-full · phoenix | [133878363446296](../evidence/preflight-p15.json#L9) | 15.741 | Eligible at tick 8. Reload preserved J0, 55 points and 28 occupied slots. |
| stale-full · black-arm | [98167065444444](../evidence/preflight-p15.json#L60) | 14.536 | Ignored the stale reading at tick 8. Eligible at tick 9. Reload preserved J0, 55 points and 28 occupied slots. |
| pack-full · black-arm | [137238849041](../evidence/preflight-p15.json#L87) | 14.116 | Eligible at tick 8. Reload preserved J0, 55 points and 28 occupied slots. |
| stale-full · phoenix | [234060046573366](../evidence/preflight-p15.json#L112) | 15.24 | Ignored the stale reading at tick 9. Eligible at tick 10. Reload preserved J0, 55 points and 28 occupied slots. |

### [Q01](../test-reports/Q01.md)

Test both gangs at the 55-point threshold. Withhold one point or one prerequisite quest at a time and check that the controller stops before acting.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| missing-lost-city · black-arm | [67185457559231](../evidence/preflight-p15.json#L34) | 14.342 | Refused at tick 8 for missing Lost City. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-points · black-arm | [189982677529750](../evidence/preflight-p15.json#L139) | 13.754 | Refused at tick 9 for missing one quest point. Reload preserved J0, 54 points and 0 occupied slots. |
| missing-dragon · black-arm | [85269328403631](../evidence/preflight-p15.json#L215) | 15.459 | Refused at tick 7 for missing Dragon Slayer. Reload preserved J0, 55 points and 0 occupied slots. |
| gang-threshold · phoenix | [33822533849872](../evidence/preflight-p15.json#L267) | 17.181 | Eligible at tick 8. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-shield · phoenix | [120889861406737](../evidence/preflight-p15.json#L293) | 19.093 | Refused at tick 9 for missing Shield of Arrav. Reload preserved J0, 55 points and 0 occupied slots. |
| gang-threshold · black-arm | [9245105198906](../evidence/preflight-p15.json#L318) | 83.816 | Lite did not produce advancing ticks. The controller never started. No decision or reload was recorded. |
| missing-merlin · phoenix | [124709860409036](../evidence/preflight-p15.json#L348) | 17.122 | Refused at tick 10 for missing Merlin’s Crystal. Reload preserved J0, 55 points and 0 occupied slots. |

### [R02](../test-reports/R02.md)

Present a three-second-old reading with an empty or full backpack. Require a later tick before the controller decides eligibility.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| stale-full · black-arm | [98167065444444](../evidence/preflight-p15.json#L60) | 14.536 | Ignored the stale reading at tick 8. Eligible at tick 9. Reload preserved J0, 55 points and 28 occupied slots. |
| stale-full · phoenix | [234060046573366](../evidence/preflight-p15.json#L112) | 15.24 | Ignored the stale reading at tick 9. Eligible at tick 10. Reload preserved J0, 55 points and 28 occupied slots. |
| stale · phoenix | [184850261588738](../evidence/preflight-p15.json#L189) | 16.623 | Ignored the stale reading at tick 10. Eligible at tick 11. Reload preserved J0, 55 points and 0 occupied slots. |
| stale · black-arm | [9683942014998](../evidence/preflight-p15.json#L241) | 17.332 | Ignored the stale reading at tick 9. Eligible at tick 10. Reload preserved J0, 55 points and 0 occupied slots. |
<!-- end preflight-p15 -->

<!-- campaign preflight-p14 -->
## Preflight · p14

**Fresh gate passed.** All ten eligible accounts passed. The five accounts missing a prerequisite stopped before gameplay. All 15 used distinct seeds and verified new checkpoint saves after reload. No action was dispatched. Each controller trace contained 14 SDK methods, all in the predicted dependency set.

[P14 receipts](../evidence/preflight-p14.json) · [controller and bench](https://github.com/notdiogenes/rs-sdk/commit/36003467391ed620b543221658b4d7743c09f91c) · campaign `267253109633677` · Bun 1.3.14 · 400 ms ticks.

Stage checksum `66aa38ff6115e53e3240d53b7ec7a75c73cba3e8c4be6eb45c4d2f1cae871271`. The verifier accepted the published result on its tested inputs.

### [clean](../test-reports/clean.md)

Start with 55 points and every prerequisite complete. Confirm eligibility without changing the journal or inventory.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| clean · black-arm | 128381053413027 | 15.052 | Eligible at tick 9. Reload preserved J0, 55 points and 0 occupied slots. |
| clean · phoenix | 245487161582566 | 14.476 | Eligible at tick 8. Reload preserved J0, 55 points and 0 occupied slots. |

### [I01](../test-reports/I01.md)

Fill the pack before login. Confirm eligibility without freeing a slot or dropping an item.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| pack-full · phoenix | 66621639918726 | 15.394 | Eligible at tick 9. Reload preserved J0, 55 points and 28 occupied slots. |
| stale-full · black-arm | 146086699885905 | 16.987 | Eligible at tick 11. Reload preserved J0, 55 points and 28 occupied slots. |
| pack-full · black-arm | 80117424756711 | 14.569 | Eligible at tick 8. Reload preserved J0, 55 points and 28 occupied slots. |
| stale-full · phoenix | 203313476997030 | 15.106 | Eligible at tick 9. Reload preserved J0, 55 points and 28 occupied slots. |

### [Q01](../test-reports/Q01.md)

Check the 55-point boundary for each gang. Withhold one prerequisite or one point and require refusal before any action.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| missing-dragon · black-arm | 160829479875873 | 13.718 | Refused for missing dragon at tick 8. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-merlin · phoenix | 125740454338790 | 14.881 | Refused for missing merlin at tick 9. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-shield · phoenix | 146902616108971 | 14.2 | Refused for missing shield at tick 7. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-lost-city · black-arm | 54723943922101 | 13.484 | Refused for missing lost-city at tick 8. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-points · black-arm | 84166067184814 | 15.064 | Refused for missing points at tick 9. Reload preserved J0, 54 points and 0 occupied slots. |
| gang-threshold · phoenix | 223453453874499 | 15.426 | Eligible at tick 9. Reload preserved J0, 55 points and 0 occupied slots. |
| gang-threshold · black-arm | 193352385904436 | 14.515 | Eligible at tick 8. Reload preserved J0, 55 points and 0 occupied slots. |

### [R02](../test-reports/R02.md)

Supply a stale state before the decision. Wait for a fresh frame, then verify eligibility and reload without acting.

| Case and gang | Fixture seed | Seconds | Decision and saved state |
| --- | --- | ---: | --- |
| stale-full · black-arm | 146086699885905 | 16.987 | Eligible at tick 11. Reload preserved J0, 55 points and 28 occupied slots. |
| stale · phoenix | 20092878838565 | 14.37 | Eligible at tick 9. Reload preserved J0, 55 points and 0 occupied slots. |
| stale · black-arm | 57999893210862 | 14.585 | Eligible at tick 11. Reload preserved J0, 55 points and 0 occupied slots. |
| stale-full · phoenix | 203313476997030 | 15.106 | Eligible at tick 9. Reload preserved J0, 55 points and 28 occupied slots. |
<!-- end preflight-p14 -->

<!-- campaign preflight-p12 -->
## Preflight · p12

**Fresh gate passed.** 10 passed, 5 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight-p12.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `159662795222871` · Bun 1.3.14 · 400 ms ticks.

### [I01](../test-reports/I01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| stale-full · black-arm | 95835546034128 | 15.61 | Waited for a fresh tick. Eligible at tick 11. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |
| pack-full · black-arm | 1737144476796 | 13.51 | Eligible at tick 8. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |
| pack-full · phoenix | 4138798041947 | 14.79 | Eligible at tick 9. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |
| stale-full · phoenix | 265387010422708 | 15.52 | Waited for a fresh tick. Eligible at tick 10. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |

### [Q01](../test-reports/Q01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| missing-points · black-arm | 19639776860293 | 16.13 | Withhold points. Refused before action. Reload preserved 54 points and J0. |
| missing-dragon · black-arm | 165674183149424 | 15.64 | Withhold dragon. Refused before action. Reload preserved 55 points and J0. |
| missing-shield · phoenix | 199299933620500 | 14.44 | Withhold shield. Refused before action. Reload preserved 55 points and J0. |
| missing-merlin · phoenix | 118245900836036 | 14.75 | Withhold merlin. Refused before action. Reload preserved 55 points and J0. |
| gang-threshold · black-arm | 107894696888781 | 15.59 | Eligible at tick 9. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| gang-threshold · phoenix | 16882955037592 | 14.5 | Eligible at tick 9. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-lost-city · black-arm | 53016047191249 | 13.65 | Withhold lost-city. Refused before action. Reload preserved 55 points and J0. |

### [R02](../test-reports/R02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| stale · phoenix | 127567153281832 | 15.88 | Waited for a fresh tick. Eligible at tick 11. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| stale-full · black-arm | 95835546034128 | 15.61 | Waited for a fresh tick. Eligible at tick 11. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |
| stale · black-arm | 143797629541496 | 14.57 | Waited for a fresh tick. Eligible at tick 10. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| stale-full · phoenix | 265387010422708 | 15.52 | Waited for a fresh tick. Eligible at tick 10. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |

### [clean](../test-reports/clean.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 215497943997262 | 14.99 | Eligible at tick 9. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| clean · phoenix | 17859112554192 | 15.07 | Eligible at tick 8. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
<!-- end preflight-p12 -->

<!-- campaign preflight-p11 -->
## Preflight · p11

**Fresh gate passed.** 10 passed, 5 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight-p11.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `75128878244938` · Bun 1.3.14 · 400 ms ticks.

### [I01](../test-reports/I01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| pack-full · phoenix | 198443683317106 | 16.08 | Eligible at tick 10. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |
| pack-full · black-arm | 79233870580397 | 14.78 | Eligible at tick 8. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |
| stale-full · black-arm | 263964293815379 | 15.93 | Waited for a fresh tick. Eligible at tick 9. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |
| stale-full · phoenix | 27004183856646 | 15.0 | Waited for a fresh tick. Eligible at tick 9. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |

### [Q01](../test-reports/Q01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| missing-dragon · black-arm | 134814597354203 | 17.43 | Withhold dragon. Refused before action. Reload preserved 55 points and J0. |
| missing-shield · phoenix | 13385224362914 | 17.95 | Withhold shield. Refused before action. Reload preserved 55 points and J0. |
| gang-threshold · black-arm | 68839275415535 | 16.24 | Eligible at tick 10. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-merlin · phoenix | 205676270634384 | 14.58 | Withhold merlin. Refused before action. Reload preserved 55 points and J0. |
| gang-threshold · phoenix | 55647931803580 | 14.9 | Eligible at tick 8. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-lost-city · black-arm | 22397342835484 | 15.68 | Withhold lost-city. Refused before action. Reload preserved 55 points and J0. |
| missing-points · black-arm | 229475443832135 | 15.15 | Withhold points. Refused before action. Reload preserved 54 points and J0. |

### [R02](../test-reports/R02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| stale · black-arm | 98505886554749 | 15.47 | Waited for a fresh tick. Eligible at tick 9. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| stale-full · black-arm | 263964293815379 | 15.93 | Waited for a fresh tick. Eligible at tick 9. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |
| stale · phoenix | 256115896299576 | 15.94 | Waited for a fresh tick. Eligible at tick 11. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| stale-full · phoenix | 27004183856646 | 15.0 | Waited for a fresh tick. Eligible at tick 9. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |

### [clean](../test-reports/clean.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · phoenix | 111510449769254 | 14.97 | Eligible at tick 8. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| clean · black-arm | 186751837448814 | 13.86 | Eligible at tick 7. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
<!-- end preflight-p11 -->

<!-- campaign preflight-p10 -->
## Preflight · p10

**Interrupted by user, zero fresh credit.** 9 passed, 5 expected refusals, 0 failures, 1 outstanding.

[Receipts and checksums](../evidence/preflight-p10.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `63375245918904` · Bun 1.3.14 · 400 ms ticks.

### [I01](../test-reports/I01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| pack-full · phoenix | 130977919385876 | 20.36 | Eligible at tick 9. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |
| pack-full · black-arm | 144181469484931 | 21.64 | Eligible at tick 10. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |
| stale-full · black-arm | 102059448412800 | 21.6 | Waited for a fresh tick. Eligible at tick 17. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |

### [Q01](../test-reports/Q01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| missing-merlin · phoenix | 252066430174746 | 17.35 | Withhold merlin. Refused before action. Reload preserved 55 points and J0. |
| missing-shield · phoenix | 201460518474759 | 18.88 | Withhold shield. Refused before action. Reload preserved 55 points and J0. |
| missing-dragon · black-arm | 18686132784346 | 20.5 | Withhold dragon. Refused before action. Reload preserved 55 points and J0. |
| gang-threshold · phoenix | 271838703153198 | 27.06 | Eligible at tick 14. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-lost-city · black-arm | 274582808101501 | 26.54 | Withhold lost-city. Refused before action. Reload preserved 55 points and J0. |
| missing-points · black-arm | 206932645936168 | 20.14 | Withhold points. Refused before action. Reload preserved 54 points and J0. |
| gang-threshold · black-arm | 190615429476477 | 17.18 | Eligible at tick 9. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |

### [R02](../test-reports/R02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| stale · phoenix | 37557213382065 | 26.02 | Waited for a fresh tick. Eligible at tick 12. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| stale · black-arm | 138651360330060 | 19.44 | Waited for a fresh tick. Eligible at tick 12. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| stale-full · black-arm | 102059448412800 | 21.6 | Waited for a fresh tick. Eligible at tick 17. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |

### [clean](../test-reports/clean.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 125702572238509 | 22.14 | Eligible at tick 8. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| clean · phoenix | 252332693292484 | 21.61 | Eligible at tick 13. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
<!-- end preflight-p10 -->

<!-- campaign preflight-r9 -->
## Preflight · r9

**Diagnostic replay, zero fresh credit.** 0 passed, 1 expected refusal, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight-r9.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `132364182464834` · Bun 1.3.14 · 400 ms ticks.

### [Q01](../test-reports/Q01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| missing-points · black-arm | 56545968171095 | 15.78 | Withhold points. Refused before action. Reload preserved 54 points and J0. |
<!-- end preflight-r9 -->

<!-- campaign preflight-r9263538120439463 -->
## Preflight · r9263538120439463

**Diagnostic replay, zero fresh credit.** 0 passed, 1 expected refusal, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight-r9263538120439463.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `260913981217417` · Bun 1.3.14 · 400 ms ticks.

### [Q01](../test-reports/Q01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| missing-dragon · black-arm | 263538120439463 | 15.1 | Withhold dragon. Refused before action. Reload preserved 55 points and J0. |
<!-- end preflight-r9263538120439463 -->

<!-- campaign preflight-r974177953260155 -->
## Preflight · r974177953260155

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight-r974177953260155.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `260913981217417` · Bun 1.3.14 · 400 ms ticks.

### [clean](../test-reports/clean.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 74177953260155 | 19.56 | Eligible at tick 11. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
<!-- end preflight-r974177953260155 -->

<!-- campaign preflight-p9 -->
## Preflight · p9

**Gate reset to 0/10.** 9 passed, 4 expected refusals, 2 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight-p9.json) · candidate `d564a86b0d651857997de030a8254b6f4d62d56a` · seed `260913981217417` · Bun 1.3.14 · 400 ms ticks.

### [I01](../test-reports/I01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| pack-full · black-arm | 236406214234931 | 18.59 | Eligible at tick 12. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |
| pack-full · phoenix | 41209899039797 | 16.18 | Eligible at tick 8. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |
| stale-full · phoenix | 232421587210623 | 19.04 | Waited for a fresh tick. Eligible at tick 10. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |
| stale-full · black-arm | 269748453482966 | 23.62 | Waited for a fresh tick. Eligible at tick 21. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |

### [Q01](../test-reports/Q01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| missing-lost-city · black-arm | 82732864773706 | 24.08 | Withhold lost-city. Refused before action. Reload preserved 55 points and J0. |
| missing-shield · phoenix | 279273050734709 | 18.27 | Withhold shield. Refused before action. Reload preserved 55 points and J0. |
| missing-merlin · phoenix | 140815575356957 | 25.18 | Withhold merlin. Refused before action. Reload preserved 55 points and J0. |
| gang-threshold · phoenix | 76484074442835 | 25.82 | Eligible at tick 14. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| gang-threshold · black-arm | 52639778777019 | 19.51 | Eligible at tick 14. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-points · black-arm | 100951096292329 | 20.06 | Withhold points. Refused before action. Reload preserved 54 points and J0. |
| missing-dragon · black-arm | 263538120439463 | 22.63 | The checkpoint was byte-identical to the original version 6 seed. Reload showed 55 points, but version 10 was never captured. No credit. |

### [R02](../test-reports/R02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| stale-full · phoenix | 232421587210623 | 19.04 | Waited for a fresh tick. Eligible at tick 10. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |
| stale · black-arm | 67389870089202 | 19.46 | Waited for a fresh tick. Eligible at tick 11. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| stale-full · black-arm | 269748453482966 | 23.62 | Waited for a fresh tick. Eligible at tick 21. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |
| stale · phoenix | 86324133149300 | 15.06 | Waited for a fresh tick. Eligible at tick 10. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |

### [clean](../test-reports/clean.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · phoenix | 163177284820691 | 21.34 | Eligible at tick 15. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| clean · black-arm | 74177953260155 | 23.17 | The checkpoint was byte-identical to the original version 6 seed. Reload showed 55 points, but version 10 was never captured. No credit. |
<!-- end preflight-p9 -->

<!-- campaign preflight-r8 -->
## Preflight · r8

**Diagnostic replay, zero fresh credit.** 0 passed, 1 expected refusal, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight-r8.json) · candidate `d564a86b0d651857997de030a8254b6f4d62d56a` · seed `132364182464834` · Bun 1.3.14 · 400 ms ticks.

### [Q01](../test-reports/Q01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| missing-points · black-arm | 56545968171095 | 26.05 | Withhold points. Refused before action. Reload preserved 54 points and J0. |
<!-- end preflight-r8 -->

<!-- campaign preflight-p8 -->
## Preflight · p8

**Fresh gate passed.** 10 passed, 5 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight-p8.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `89696702193458` · Bun 1.3.14 · 400 ms ticks.

### [I01](../test-reports/I01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| pack-full · black-arm | 279019716890060 | 18.72 | Eligible at tick 11. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |
| stale-full · black-arm | 61773325961102 | 18.48 | Waited for a fresh tick. Eligible at tick 10. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |
| pack-full · phoenix | 23368860263797 | 15.74 | Eligible at tick 8. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |
| stale-full · phoenix | 2855752827636 | 16.7 | Waited for a fresh tick. Eligible at tick 10. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |

### [Q01](../test-reports/Q01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| missing-shield · phoenix | 122341009761188 | 18.91 | Withhold shield. Refused before action. Reload preserved 55 points and J0. |
| missing-merlin · phoenix | 120975116271713 | 18.33 | Withhold merlin. Refused before action. Reload preserved 55 points and J0. |
| missing-points · black-arm | 199631917016387 | 17.79 | Withhold points. Refused before action. Reload preserved 54 points and J0. |
| gang-threshold · black-arm | 4697916070188 | 17.6 | Eligible at tick 9. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| missing-dragon · black-arm | 143819455945510 | 18.33 | Withhold dragon. Refused before action. Reload preserved 55 points and J0. |
| missing-lost-city · black-arm | 163646556087502 | 17.25 | Withhold lost-city. Refused before action. Reload preserved 55 points and J0. |
| gang-threshold · phoenix | 123528708750695 | 16.4 | Eligible at tick 9. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |

### [R02](../test-reports/R02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| stale-full · black-arm | 61773325961102 | 18.48 | Waited for a fresh tick. Eligible at tick 10. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |
| stale · black-arm | 274939383026906 | 17.13 | Waited for a fresh tick. Eligible at tick 11. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| stale · phoenix | 53594564160527 | 16.3 | Waited for a fresh tick. Eligible at tick 9. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| stale-full · phoenix | 2855752827636 | 16.7 | Waited for a fresh tick. Eligible at tick 10. No gameplay action. Reload preserved J0, 55 points and 28 occupied slots. |

### [clean](../test-reports/clean.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 176505632513208 | 18.03 | Eligible at tick 10. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
| clean · phoenix | 82513191757110 | 17.71 | Eligible at tick 9. No gameplay action. Reload preserved J0, 55 points and 0 occupied slots. |
<!-- end preflight-p8 -->

<!-- campaign preflight-r7 -->
## Preflight · r7

**Diagnostic replay, zero fresh credit.** 0 passed, 1 expected refusal, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight-r7.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `132364182464834` · Bun 1.3.14 · 400 ms ticks.

### [Q01](../test-reports/Q01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| missing-points · black-arm | 56545968171095 | 15.1 | Withhold points. Refused before action. Reload preserved 54 points and J0. |
<!-- end preflight-r7 -->

<!-- campaign preflight-p7 -->
## Preflight · p7

**Gate reset to 0/10.** 10 verified, 4 expected blocks, 1 failure, 0 missing receipts.

Verify eligibility before any gameplay action. Preserve the journal, points, backpack and equipment through a save and reload.

Candidate `ab810da0651df0a19acaf48ab7371a5893822bcc` · [Run evidence and SHA-256 checksums](../evidence/preflight-p7.json) · campaign seed `132364182464834` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

The [controller](../../../../tasks/quests/heroes-quest.ts) used [seeded accounts](../heroes_seeds.py) and the [bench checks](../adapter.py). See [Achietties’ dialogue](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) and the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2).

### [I01 · Backpack capacity](../test-reports/I01.md)

Fill the pack with buckets (1925). The controller must preserve their counts while completing this checkpoint without making room for new items.

The controller waited for a later tick in 2 cases with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. The controller dispatched 0 gameplay actions across 4 eligible decisions. The reloaded journal read `not-started`.

### [Q01 · Quest prerequisites and journal](../test-reports/Q01.md)

Verify the [server requirements](../../../../../server/content/scripts/quests/quest_hero/scripts/quest_hero.rs2) and current journal before advancing. Each intentionally missing prerequisite must stop the controller without changing the account.

The controller dispatched 0 gameplay actions across 2 eligible decisions. The reloaded journal read `not-started`. The journal stayed untouched when the following prerequisites were missing — Dragon Slayer, Lost City, Merlin’s Crystal, Shield of Arrav. Fixture `missing-points` (seed 56545968171095) failed. Local engine startup stopped before login with SQLITE_BUSY_RECOVERY while opening the database.

### [R02 · Stale state](../test-reports/R02.md)

The [age probe](../stale.ts) makes a frame appear 3,000 ms old. The controller must wait for a fresh observation before deciding eligibility.

The controller waited for a later tick in 4 cases with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. The controller dispatched 0 gameplay actions across 4 eligible decisions. The reloaded journal read `not-started`.

### [clean · Clean controls](../test-reports/clean.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

The controller dispatched 0 gameplay actions across 2 eligible decisions. The reloaded journal read `not-started`.

This run covers only the stated checkpoint and its recorded fixtures. See the [suite](../suite.json) for remaining work.
<!-- end preflight-p7 -->

<!-- campaign preflight-p6 -->
## Preflight · p6

**10/10 fresh passes.** 10 verified, 5 expected blocks, 0 failures, 0 missing receipts.

Verify eligibility before any gameplay action. Preserve the journal, points, backpack and equipment through a save and reload.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · [Run evidence and SHA-256 checksums](../evidence/preflight-p6.json) · campaign seed `211157695110275` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

The [controller](../../../../tasks/quests/heroes-quest.ts) used [seeded accounts](../heroes_seeds.py) and the [bench checks](../adapter.py). See [Achietties’ dialogue](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) and the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2).

### [I01 · Backpack capacity](../test-reports/I01.md)

Fill the pack with buckets (1925). The controller must preserve their counts while completing this checkpoint without making room for new items.

The controller waited for a later tick in 2 cases with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. The controller dispatched 0 gameplay actions across 4 eligible decisions. The reloaded journal read `not-started`.

### [Q01 · Quest prerequisites and journal](../test-reports/Q01.md)

Verify the [server requirements](../../../../../server/content/scripts/quests/quest_hero/scripts/quest_hero.rs2) and current journal before advancing. Each intentionally missing prerequisite must stop the controller without changing the account.

The controller dispatched 0 gameplay actions across 2 eligible decisions. The reloaded journal read `not-started`. The journal stayed untouched when the following prerequisites were missing — Merlin’s Crystal, Lost City, one quest point, Dragon Slayer, Shield of Arrav.

### [R02 · Stale state](../test-reports/R02.md)

The [age probe](../stale.ts) makes a frame appear 3,000 ms old. The controller must wait for a fresh observation before deciding eligibility.

The controller waited for a later tick in 4 cases with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. The controller dispatched 0 gameplay actions across 4 eligible decisions. The reloaded journal read `not-started`.

### [clean · Clean controls](../test-reports/clean.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

The controller dispatched 0 gameplay actions across 2 eligible decisions. The reloaded journal read `not-started`.

This run covers only the stated checkpoint and its recorded fixtures. See the [suite](../suite.json) for remaining work.
<!-- end preflight-p6 -->

<!-- campaign preflight-p5 -->
## Preflight · p5

The workspace stopped after 14 receipts. The last fixture did not finish reloading. This run was interrupted and has no fresh credit.

**Provisional receipts, no fresh credit.** 9 verified, 5 expected blocks, 0 failures, 1 missing receipt.

Verify eligibility before any gameplay action. Preserve the journal, points, backpack and equipment through a save and reload.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · [Run evidence and SHA-256 checksums](../evidence/preflight-p5.json) · campaign seed `261580820526611` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

The [controller](../../../../tasks/quests/heroes-quest.ts) used [seeded accounts](../heroes_seeds.py) and the [bench checks](../adapter.py). See [Achietties’ dialogue](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) and the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2).

Outstanding fixtures include `pack-full` (27009023195011).

### [I01 · Backpack capacity](../test-reports/I01.md)

Fill the pack with buckets (1925). The controller must preserve their counts while completing this checkpoint without making room for new items.

The controller waited for a later tick in 2 cases with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. The controller dispatched 0 gameplay actions across 3 eligible decisions. The reloaded journal read `not-started`.

### [Q01 · Quest prerequisites and journal](../test-reports/Q01.md)

Verify the [server requirements](../../../../../server/content/scripts/quests/quest_hero/scripts/quest_hero.rs2) and current journal before advancing. Each intentionally missing prerequisite must stop the controller without changing the account.

The controller dispatched 0 gameplay actions across 2 eligible decisions. The reloaded journal read `not-started`. The journal stayed untouched when the following prerequisites were missing — Merlin’s Crystal, Shield of Arrav, Dragon Slayer, Lost City, one quest point.

### [R02 · Stale state](../test-reports/R02.md)

The [age probe](../stale.ts) makes a frame appear 3,000 ms old. The controller must wait for a fresh observation before deciding eligibility.

The controller waited for a later tick in 4 cases with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. The controller dispatched 0 gameplay actions across 4 eligible decisions. The reloaded journal read `not-started`.

### [clean · Clean controls](../test-reports/clean.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

The controller dispatched 0 gameplay actions across 2 eligible decisions. The reloaded journal read `not-started`.

This run covers only the stated checkpoint and its recorded fixtures. See the [suite](../suite.json) for remaining work.
<!-- end preflight-p5 -->

<!-- campaign preflight-p4 -->
## Preflight · p4

**10/10 fresh passes.** 10 verified, 5 expected blocks, 0 failures, 0 missing receipts.

Verify eligibility before any gameplay action. Preserve the journal, points, backpack and equipment through a save and reload.

Candidate `3cfbd5b08a7d09a226a9484dcca328093a66ed66` · [Run evidence and SHA-256 checksums](../evidence/preflight-p4.json) · campaign seed `125359155928925` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

The [controller](../../../../tasks/quests/heroes-quest.ts) used [seeded accounts](../heroes_seeds.py) and the [bench checks](../adapter.py). See [Achietties’ dialogue](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) and the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2).

### [I01 · Backpack capacity](../test-reports/I01.md)

Fill the pack with buckets (1925). The controller must preserve their counts while completing this checkpoint without making room for new items.

The controller waited for a later tick in 2 cases with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. The controller dispatched 0 gameplay actions across 4 eligible decisions. The reloaded journal read `not-started`.

### [Q01 · Quest prerequisites and journal](../test-reports/Q01.md)

Verify the [server requirements](../../../../../server/content/scripts/quests/quest_hero/scripts/quest_hero.rs2) and current journal before advancing. Each intentionally missing prerequisite must stop the controller without changing the account.

The controller dispatched 0 gameplay actions across 2 eligible decisions. The reloaded journal read `not-started`. The journal stayed untouched when the following prerequisites were missing — Merlin’s Crystal, Lost City, Shield of Arrav, Dragon Slayer, one quest point.

### [R02 · Stale state](../test-reports/R02.md)

The [age probe](../stale.ts) makes a frame appear 3,000 ms old. The controller must wait for a fresh observation before deciding eligibility.

The controller waited for a later tick in 4 cases with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. The controller dispatched 0 gameplay actions across 4 eligible decisions. The reloaded journal read `not-started`.

### [clean · Clean controls](../test-reports/clean.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

The controller dispatched 0 gameplay actions across 2 eligible decisions. The reloaded journal read `not-started`.

This run covers only the stated checkpoint and its recorded fixtures. See the [suite](../suite.json) for remaining work.
<!-- end preflight-p4 -->

<!-- campaign preflight-p3 -->
## Preflight · p3

**10/10 fresh passes.** 10 verified, 5 expected blocks, 0 failures, 0 missing receipts.

Verify eligibility before any gameplay action. Preserve the journal, points, backpack and equipment through a save and reload.

Candidate `702b22a567b6456a6473fbbc7aaf62d73596121a` · [Run evidence and SHA-256 checksums](../evidence/preflight-p3.json) · campaign seed `13948883638472` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

The [controller](../../../../tasks/quests/heroes-quest.ts) used [seeded accounts](../heroes_seeds.py) and the [bench checks](../adapter.py). See [Achietties’ dialogue](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) and the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2).

### [I01 · Backpack capacity](../test-reports/I01.md)

Fill the pack with buckets (1925). The controller must preserve their counts while completing this checkpoint without making room for new items.

The controller waited for a later tick in 2 cases with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. The controller dispatched 0 gameplay actions across 4 eligible decisions. The reloaded journal read `not-started`.

### [Q01 · Quest prerequisites and journal](../test-reports/Q01.md)

Verify the [server requirements](../../../../../server/content/scripts/quests/quest_hero/scripts/quest_hero.rs2) and current journal before advancing. Each intentionally missing prerequisite must stop the controller without changing the account.

The controller dispatched 0 gameplay actions across 2 eligible decisions. The reloaded journal read `not-started`. The journal stayed untouched when the following prerequisites were missing — Lost City, Merlin’s Crystal, Dragon Slayer, one quest point, Shield of Arrav.

### [R02 · Stale state](../test-reports/R02.md)

The [age probe](../stale.ts) makes a frame appear 3,000 ms old. The controller must wait for a fresh observation before deciding eligibility.

The controller waited for a later tick in 4 cases with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. The controller dispatched 0 gameplay actions across 4 eligible decisions. The reloaded journal read `not-started`.

### [clean · Clean controls](../test-reports/clean.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

The controller dispatched 0 gameplay actions across 2 eligible decisions. The reloaded journal read `not-started`.

This run covers only the stated checkpoint and its recorded fixtures. See the [suite](../suite.json) for remaining work.
<!-- end preflight-p3 -->

<!-- campaign preflight-p2 -->
## Preflight · p2

**10/10 fresh passes.** 10 verified, 5 expected blocks, 0 failures, 0 missing receipts.

Local commit and [published candidate](https://github.com/notdiogenes/rs-sdk/commit/9aeaab14e9633e7cf0bcfd74b5231cdc90d3cd28) share Git tree `ca13654b222f5bd607490fc49ea2201a95c54656`.

Verify eligibility before any gameplay action. Preserve the journal, points, backpack and equipment through a save and reload.

Candidate `e07b39b0252f86658b890d343379799c9c7d5912` · [Run evidence and SHA-256 checksums](../evidence/preflight-p2.json) · campaign seed `70556078469751` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

The [controller](../../../../tasks/quests/heroes-quest.ts) used [seeded accounts](../heroes_seeds.py) and the [bench checks](../adapter.py). See [Achietties’ dialogue](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) and the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2).

### [I01 · Backpack capacity](../test-reports/I01.md)

Fill the pack with buckets (1925). The controller must preserve their counts while completing this checkpoint without making room for new items.

The controller waited for a later tick in 2 cases with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. The controller dispatched 0 gameplay actions across 4 eligible decisions. The reloaded journal read `not-started`.

### [Q01 · Quest prerequisites and journal](../test-reports/Q01.md)

Verify the [server requirements](../../../../../server/content/scripts/quests/quest_hero/scripts/quest_hero.rs2) and current journal before advancing. Each intentionally missing prerequisite must stop the controller without changing the account.

The controller dispatched 0 gameplay actions across 2 eligible decisions. The reloaded journal read `not-started`. The journal stayed untouched when the following prerequisites were missing — Dragon Slayer, one quest point, Shield of Arrav, Merlin’s Crystal, Lost City.

### [R02 · Stale state](../test-reports/R02.md)

The [age probe](../stale.ts) makes a frame appear 3,000 ms old. The controller must wait for a fresh observation before deciding eligibility.

The controller waited for a later tick in 4 cases with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. The controller dispatched 0 gameplay actions across 4 eligible decisions. The reloaded journal read `not-started`.

### [clean · Clean controls](../test-reports/clean.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

The controller dispatched 0 gameplay actions across 2 eligible decisions. The reloaded journal read `not-started`.

This run covers only the stated checkpoint and its recorded fixtures. See the [suite](../suite.json) for remaining work.
<!-- end preflight-p2 -->

## Earlier evidence

**10/10 fresh passes, 5 expected blocks, 0 failures.** The [entry point](../../../../tasks/quests/heroes-quest.ts) must return the correct admission decision without changing the account. Every save loaded on plane 0 at (2904,3510). All 15 checks left Heroes’ Quest untouched, dispatched no gameplay action and preserved the checked state after reload. This checkpoint stops before speaking to Achietties.

Candidate `8a9561bae710c6bb936b149bef8c78ab20db45e1` · [receipts and SHA-256 checksums](../evidence/preflight.json) · campaign seed `270751007775666` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

## [clean · Clean controls](../test-reports/clean.md)

Could a fresh, eligible account enter? Each [synthetic save](../heroes_seeds.py) completed one Shield branch and the three other prerequisites. At exactly 55 points the entry check returned eligible for both without dispatch. The untouched journal, points and empty pack survived reload.

## [I01 · Full backpack](../test-reports/I01.md)

Does admission depend on room? The [adapter](../adapter.py) filled all 28 slots with buckets (1925). Both profiles were eligible with and without a stale reading. All 28 buckets were present after reload. This test does not check banking for later scenes.

## [R02 · Stale reading](../test-reports/R02.md)

Would an old frame authorize progression? The [preload](../stale.ts) reported 3,000 ms of age on one advancing frame. For each gang, with an empty and full pack, the decision came on a later tick. Saved items and points did not change. A client restart remains a separate probe.

## [Q01 · Quest prerequisites](../test-reports/Q01.md)

Do the [server conditions](../../../../../server/content/scripts/quests/quest_hero/scripts/quest_hero.rs2) hold independently? Each gang passed the exact 55-point threshold. Removing a single point blocked entry with all quest flags present. Removing each quest separately while replacing its points blocked only that quest. Each refusal exited 1 before interaction, left Heroes untouched and preserved the expected points on reload.

## Limits and next check

[I02 supply recovery](../item-fallbacks.md), action interruption, repeated death, partner coordination, reward and the [acceptance stage](../suite.json) remain pending. Every change to a participating file requires a new preflight run before pairing.

## Issue 201 campaign 154887821131528

**Fresh gate passed.** 10 passes, 5 expected refusals, 0 failures, 0 incomplete. Tested [ed9be42](https://github.com/notdiogenes/rs-sdk/commit/ed9be42f142658c077431bae7d1c3ccee12c7528) at 400 ms. The cases cover both gang routes, the packed-inventory and stale-frame variants, and the supported prerequisite refusals. [Campaign receipts](../evidence/preflight-201-154887821131528.json)

| Case | Seed | Result | Verified handoff or reason |
| --- | ---: | --- | --- |
| pack-full · black-arm | 260501360652418 | pass | preflight at tick 10. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| missing-shield · phoenix | 253040407026810 | block | Expected refusal for shield. Preserved the required saved state. |
| stale · phoenix | 234432268235045 | pass | preflight at tick 9. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| gang-threshold · phoenix | 94724739394471 | pass | preflight at tick 9. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| missing-merlin · phoenix | 275426339328498 | block | Expected refusal for merlin. Preserved the required saved state. |
| stale-full · phoenix | 62322045163812 | pass | preflight at tick 10. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| missing-lost-city · black-arm | 37350754051080 | block | Expected refusal for lost-city. Preserved the required saved state. |
| clean · black-arm | 230269754015859 | pass | preflight at tick 9. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| stale · black-arm | 264179668287365 | pass | preflight at tick 10. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| missing-points · black-arm | 183379266119139 | block | Expected refusal for points. Preserved the required saved state. |
| stale-full · black-arm | 3104700256026 | pass | preflight at tick 9. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| pack-full · phoenix | 76555280536117 | pass | preflight at tick 9. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| gang-threshold · black-arm | 77770846752768 | pass | preflight at tick 10. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| clean · phoenix | 81500035534353 | pass | preflight at tick 8. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| missing-dragon · black-arm | 50774476179961 | block | Expected refusal for dragon. Preserved the required saved state. |

## Issue 201 campaign 263388458609464

**Fresh gate passed.** 10 passes, 5 expected refusals, 0 failures, 0 incomplete. Tested [473978d](https://github.com/notdiogenes/rs-sdk/commit/473978d0f05a0a31f26fb9750be012f2c15470a6) at 400 ms. The cases cover both gang routes, the packed-inventory and stale-frame variants, and the supported prerequisite refusals. [Campaign receipts](../evidence/preflight-201-263388458609464.json)

| Case | Seed | Result | Verified handoff or reason |
| --- | ---: | --- | --- |
| stale-full · phoenix | 47990553869396 | pass | preflight at tick 9. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| missing-merlin · phoenix | 2005771443658 | block | Expected refusal for merlin. Preserved the required saved state. |
| missing-shield · phoenix | 14579982679987 | block | Expected refusal for shield. Preserved the required saved state. |
| gang-threshold · phoenix | 140932534065300 | pass | preflight at tick 9. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| clean · phoenix | 66330633370303 | pass | preflight at tick 9. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| missing-lost-city · black-arm | 196739348612159 | block | Expected refusal for lost-city. Preserved the required saved state. |
| missing-dragon · black-arm | 120935113659110 | block | Expected refusal for dragon. Preserved the required saved state. |
| clean · black-arm | 253042588901178 | pass | preflight at tick 10. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| gang-threshold · black-arm | 110005957725772 | pass | preflight at tick 8. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| pack-full · black-arm | 116680249467151 | pass | preflight at tick 8. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| pack-full · phoenix | 275711077645053 | pass | preflight at tick 8. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| stale · black-arm | 73936537756901 | pass | preflight at tick 10. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| stale · phoenix | 136954334490402 | pass | preflight at tick 11. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| missing-points · black-arm | 105245640306668 | block | Expected refusal for points. Preserved the required saved state. |
| stale-full · black-arm | 154025280753185 | pass | preflight at tick 9. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |

## Issue 201 campaign 267585029790794

**Fresh gate passed.** 10 passes, 5 expected refusals, 0 failures, 0 incomplete. Tested [e39900b](https://github.com/notdiogenes/rs-sdk/commit/d417bfe9ed36cbb96aeb9743151c4a8ea182c5dc) at 400 ms. The cases cover both gang routes, the packed-inventory and stale-frame variants, and the supported prerequisite refusals. [Campaign receipts](../evidence/preflight-201-267585029790794.json)

| Case | Seed | Result | Verified handoff or reason |
| --- | ---: | --- | --- |
| missing-points · black-arm | 191419858059922 | block | Expected refusal for points. Preserved the required saved state. |
| clean · phoenix | 107935194294697 | pass | preflight at tick 7. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| missing-shield · phoenix | 94154530306001 | block | Expected refusal for shield. Preserved the required saved state. |
| stale-full · phoenix | 98183643729241 | pass | preflight at tick 10. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| missing-merlin · phoenix | 254234904342306 | block | Expected refusal for merlin. Preserved the required saved state. |
| gang-threshold · black-arm | 147491021877888 | pass | preflight at tick 8. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| missing-lost-city · black-arm | 193825350840179 | block | Expected refusal for lost-city. Preserved the required saved state. |
| clean · black-arm | 201949850376742 | pass | preflight at tick 11. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| stale · black-arm | 231775526555064 | pass | preflight at tick 17. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| missing-dragon · black-arm | 276890979083264 | block | Expected refusal for dragon. Preserved the required saved state. |
| gang-threshold · phoenix | 130843382585112 | pass | preflight at tick 10. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| stale-full · black-arm | 51993872039749 | pass | preflight at tick 10. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| stale · phoenix | 150090238052733 | pass | preflight at tick 9. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| pack-full · phoenix | 176055943492667 | pass | preflight at tick 9. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |
| pack-full · black-arm | 114893320645652 | pass | preflight at tick 8. Reloaded at [2904, 3510, 0] with journal not-started and 55 QP. |

## Issue 201 campaign 182567721840062

**Fresh gate passed.** 10 passes, 5 expected refusals, 0 failures and 0 incomplete. Tested [`e62b384`](https://github.com/notdiogenes/rs-sdk/commit/e62b384a7a0fea02c57b8cedbeacee3609341fb0) at 400 ms. [Campaign receipts](../evidence/preflight-201-182567721840062.json)

| Case | Fixture seed | Result | Live and saved outcome |
| --- | ---: | --- | --- |
| gang-threshold | 140696739638704 | pass | preflight at tick 9. Reloaded at [2904, 3510, 0] with 55 quest points. |
| missing-lost-city | 36489451382632 | block | lost-city. Reloaded at [2904, 3510, 0] with 55 quest points. |
| gang-threshold | 248835716998905 | pass | preflight at tick 9. Reloaded at [2904, 3510, 0] with 55 quest points. |
| stale-full | 184657123920335 | pass | preflight at tick 9. Reloaded at [2904, 3510, 0] with 55 quest points. |
| missing-merlin | 52166455503175 | block | merlin. Reloaded at [2904, 3510, 0] with 55 quest points. |
| missing-shield | 56254374872877 | block | shield. Reloaded at [2904, 3510, 0] with 55 quest points. |
| missing-dragon | 45083014304599 | block | dragon. Reloaded at [2904, 3510, 0] with 55 quest points. |
| stale | 111047037999500 | pass | preflight at tick 9. Reloaded at [2904, 3510, 0] with 55 quest points. |
| missing-points | 145756000030210 | block | points. Reloaded at [2904, 3510, 0] with 54 quest points. |
| stale-full | 222766055364228 | pass | preflight at tick 10. Reloaded at [2904, 3510, 0] with 55 quest points. |
| stale | 189533604810643 | pass | preflight at tick 9. Reloaded at [2904, 3510, 0] with 55 quest points. |
| pack-full | 278974261362879 | pass | preflight at tick 8. Reloaded at [2904, 3510, 0] with 55 quest points. |
| clean | 114363128171286 | pass | preflight at tick 9. Reloaded at [2904, 3510, 0] with 55 quest points. |
| pack-full | 81406410828315 | pass | preflight at tick 9. Reloaded at [2904, 3510, 0] with 55 quest points. |
| clean | 218620771354241 | pass | preflight at tick 9. Reloaded at [2904, 3510, 0] with 55 quest points. |
