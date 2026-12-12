# Heroes’ Quest references and earlier runs

Archived from [#193](https://github.com/notdiogenes/rs-sdk/issues/193) at the [3c61dc9 snapshot](https://github.com/notdiogenes/rs-sdk/commit/3c61dc9dbb5abcc62335286a8c7a675ece13612f). See the issue for current qualification.

## Context and sources

- [Entry, rewards](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c50214/server/content/scripts/quests/quest_hero/scripts/quest_hero.rs2)
- [Journal](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c50214/server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2)
- [Achietties](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c50214/server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2)
- [Stage constants](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c50214/server/content/scripts/quests/quest_hero/configs/quest_hero.constant)
- [Points](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c50214/server/content/scripts/general/configs/quest.constant)
- [Login recount](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c50214/server/content/scripts/general/scripts/quests.rs2)
- [Quest list](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c50214/server/content/pack/interface.pack)
- [Item IDs](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c50214/server/content/pack/obj.pack)
- [Catalog](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c50214/control/dashboard-task-catalog.ts)
- [Plan](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c50214/control/dashboard-plan.ts)
- [Actions](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c50214/sdk/API.md)
- [Development gates][hq-source-1]
- [Handoff](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c50214/docs/agents/script-project.md)
- [Scenarios](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c50214/docs/agents/fleet-desk-bench-suite.md)

## Earlier evidence

[Earlier J0 trials, island replay and full4][hq-mvp] · [First joint trades and disconnections](https://github.com/notdiogenes/rs-sdk/issues/193#issuecomment-7657279920)

[Previous qualifications, diagnostics and assignment history](https://github.com/notdiogenes/rs-sdk/issues/193#issuecomment-7655789776)

[p9](https://github.com/notdiogenes/rs-sdk/blob/a192f5748509/control/bench/projects/heroes-quest/evidence/preflight-p9.json) · 9 passes and 4 refusals, reset after 2 stale saves. [Write boundary and test results](https://github.com/notdiogenes/rs-sdk/blob/50f3e75ce094/control/bench/projects/heroes-quest/checks.md#wait-for-the-logout-write).

[Castle Wars](https://github.com/notdiogenes/rs-sdk/blob/e6069b4286ff/control/bench/projects/heroes-quest/evidence/ice-kit-castle.json) and [total loss](https://github.com/notdiogenes/rs-sdk/blob/e6069b4286ff/control/bench/projects/heroes-quest/evidence/ice-kit-loss.json) failed before controller startup. [Inventory reserve][hq-source-7] passed.

[1151cee results](https://github.com/notdiogenes/rs-sdk/blob/1151ceeb5ad1/control/bench/projects/heroes-quest/stage-reports/preflight.md) · [p6, a3 and pa3](https://github.com/notdiogenes/rs-sdk/blob/8ce0aec286bc/control/bench/projects/heroes-quest/README.md#earlier-campaigns).

[e111c59 diagnostics](https://github.com/notdiogenes/rs-sdk/blob/46f1f188be85/control/bench/projects/heroes-quest/stage-reports/ice-kit.md) · Rogue gained 35 coins. Bob charged one and the gate ten. Saved 24, eight meals and J1. [Egg](https://github.com/notdiogenes/rs-sdk/blob/46f1f188be85/control/bench/projects/heroes-quest/evidence/ice-kit-egg.json) and [pot](https://github.com/notdiogenes/rs-sdk/blob/46f1f188be85/control/bench/projects/heroes-quest/evidence/ice-kit-pot.json) failed.

[Failed iron pickup on e111c59](https://github.com/notdiogenes/rs-sdk/blob/d0353a9a312b/control/bench/projects/heroes-quest/evidence/ice-kit-iron.json) · no handoff or reload.


[9e55bba balance failures](https://github.com/notdiogenes/rs-sdk/blob/e111c59fd8ca/control/bench/projects/heroes-quest/stage-reports/ice-kit.md) added to known replays. [Fix](https://github.com/notdiogenes/rs-sdk/commit/49e6318901ab398e70d7396e98a2a06817bf1b58) checks the separate toll.

Ice kit probe seed 225445259120671 on 9e55bba · four verified handoffs, two expected build refusals, no failures. No fresh credit.

[3cfbd5b](https://github.com/notdiogenes/rs-sdk/commit/3cfbd5b08a7d09a226a9484dcca328093a66ed66) passed preflight 10/10 with five blocks, acceptance 14/14 and the combined run 13/13, including both targeted replays separately. The former full-file rule reset those counts.

[Admission pair passed][hq-source-4] 13/13 on fresh seed 191852362211680. [Original failures and replays][hq-source-8] retain their own counts. The new admission pair recovered twice in one invocation and verified the journal after reload.

[Original plan and replay commands][hq-source-8]. Both original failures were replayed with identical fixture definitions on 3cfbd5b and reloaded at stage 1.

[Two gap regressions](https://github.com/notdiogenes/rs-sdk/blob/e111c59fd8ca/control/bench/projects/heroes-quest/test-reports/D01.md) passed with the corrected controller and no duplicate dialogue. Fresh acceptance had 14/14 confirmed after reload.

[702b22a](https://github.com/notdiogenes/rs-sdk/commit/702b22a567b6456a6473fbbc7aaf62d73596121a) had 10/10 + five expected blocks and 12/12 acceptance. Their receipts are historical after changes to the shared dialogue observer. [Recovery tests](https://github.com/notdiogenes/rs-sdk/blob/e111c59fd8ca/control/tasks/quests/dialogue-observation.test.ts).

[Failed pair][hq-source-4]. The two waits elapsed at 29,386 and 30,111 ms. No reload confirmation for those two. All nine other accounts verified, including the two-death run.

Paired admission seed 155616524585165 reset to 0/10 after a `talk-zero` and a `clean` exit 1. Retain both receipts for diagnosis and replay.

[Admission results][hq-source-3] retain all 12 fresh receipts and [a planned interruption](https://github.com/notdiogenes/rs-sdk/blob/e111c59fd8ca/control/bench/projects/heroes-quest/test-reports/R01.md). The report generator initially lacked a restart label. Re-rendered without changing the campaign.

[Preflight p2](https://github.com/notdiogenes/rs-sdk/blob/e111c59fd8ca/control/bench/projects/heroes-quest/evidence/preflight-p2.json) passed 10/10 with five expected blocks before adding the travel executor checksum. [Checks and limitations](https://github.com/notdiogenes/rs-sdk/blob/50f3e75ce094/control/bench/projects/heroes-quest/checks.md).

[Diagnostics][hq-source-9] give no gate credit. The first return via glider failed after a one-tile offset. The second recovered twice on foot. The [shared glider correction](https://github.com/notdiogenes/rs-sdk/commit/aa79ee3056cb9d19c07663d7182b1878b0809238) has separate simulated regressions. [Pickaxe source tests](https://github.com/notdiogenes/rs-sdk/blob/e111c59fd8ca/control/tasks/mining-pickaxes.test.ts) and [meal source tests](https://github.com/notdiogenes/rs-sdk/blob/e111c59fd8ca/control/tasks/quest-meals.test.ts) still need gameplay verification.

Preflight on the original candidate passed 10/10 with five expected blocks and no failures. [Original campaign](https://github.com/notdiogenes/rs-sdk/blob/e111c59fd8ca/control/bench/projects/heroes-quest/evidence/preflight.json).

## Coverage and replay

[Fixture audit](https://github.com/notdiogenes/rs-sdk/blob/8c0d9e9e61e8/control/bench/projects/heroes-quest/fixture-coverage.md) · [Scenario matrix](https://github.com/notdiogenes/rs-sdk/blob/50f3e75ce094/control/bench/projects/heroes-quest/suite.json) · [Setup and replay command][hq-source-6]. Wire each subsequent fixture and fault before planning that group. Run adjacent pairs in one invocation with both handoffs, then both partner roles and an independent completed-account rerun. Keep failures and interrupted probes even when the counter resets. No live incident supplied.

## Test reports

[All test reports](https://github.com/notdiogenes/rs-sdk/blob/50f3e75ce094/control/bench/projects/heroes-quest/test-reports/README.md) · [Ice scope comparison](https://github.com/notdiogenes/rs-sdk/blob/d750200a1f8c/control/bench/projects/heroes-quest/ice-scope-impact.json)

Full I02 and catastrophic loss coverage remains pending. [C01 diagnostics][hq-source-9]. Record results in the item matrix and per-test reports.

[hq-source-1]: https://github.com/notdiogenes/rs-sdk/blob/637f627feb35/docs/agents/quest-development.md
[hq-source-2]: https://github.com/notdiogenes/rs-sdk/blob/e111c59fd8ca/control/bench/projects/heroes-quest/stage-reports/preflight.md
[hq-source-3]: https://github.com/notdiogenes/rs-sdk/blob/e111c59fd8ca/control/bench/projects/heroes-quest/stage-reports/accept.md
[hq-source-4]: https://github.com/notdiogenes/rs-sdk/blob/e111c59fd8ca/control/bench/projects/heroes-quest/stage-reports/preflight--accept.md
[hq-source-5]: https://github.com/notdiogenes/rs-sdk/blob/303fc66a3f1c/control/bench/projects/heroes-quest/stage-reports/preflight--accept.md
[hq-source-6]: https://github.com/notdiogenes/rs-sdk/blob/8ce0aec286bc/control/bench/projects/heroes-quest/README.md#local-replay
[hq-source-7]: https://github.com/notdiogenes/rs-sdk/blob/e6069b4286ff/control/bench/projects/heroes-quest/evidence/ice-kit-purse.json
[hq-source-8]: https://github.com/notdiogenes/rs-sdk/blob/50f3e75ce094/control/bench/projects/heroes-quest/checks.md#replay-the-original-two-failures
[hq-source-9]: https://github.com/notdiogenes/rs-sdk/blob/e111c59fd8ca/control/bench/projects/heroes-quest/test-reports/C01.md
[hq-rerun]: https://github.com/notdiogenes/rs-sdk/blob/3c61dc9dbb5a/control/bench/projects/heroes-quest/stage-reports/rerun.md
[hq-normal]: https://github.com/notdiogenes/rs-sdk/blob/a4cbab5b1f97/control/bench/projects/heroes-quest/test-reports/clean.md#normal-route-checks
[hq-lair]: https://github.com/notdiogenes/rs-sdk/blob/c3b962fa7ba5/control/bench/projects/heroes-quest/stage-reports/ice-lair.md
[hq-mvp]: https://github.com/notdiogenes/rs-sdk/blob/069c3b4/control/bench/projects/heroes-quest/stage-reports/end-to-end.md
[hq-full4]: https://github.com/notdiogenes/rs-sdk/blob/069c3b4/control/bench/projects/heroes-quest/evidence/end-to-end-full4.json
