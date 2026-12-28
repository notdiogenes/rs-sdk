# PvP training history

![Win and survival by checkpoint](training-history.png)

Compare rates within each shared panel. Enemy mix, gear, retreat rules, starting depth and safety coverage changed between studies. The bars pool the counts reported for each benchmark. The black marks show its own comparison policy. Click a row for its original data.

## Development timeline

Commit times on 27 December 2026 in New York. The graph highlights selected milestones. The table includes all 31 earlier commits tagged with the issue.

| Time | Milestone |
| --- | --- |
| 13:04 | [Add local lockstep PvP arena, melee replays and in-process throughput benchmark](https://github.com/notdiogenes/rs-sdk/commit/4f2878610e515607fed7adac961557d5f8ca5a00) |
| 13:21 | [Verify PvP eating decisions against Lite and speed up stationary rollouts](https://github.com/notdiogenes/rs-sdk/commit/f30233a174d7420d6c4819544668dd9f215f43c3) |
| 13:44 | [Train and evaluate local PvP eating policies with paired rollouts](https://github.com/notdiogenes/rs-sdk/commit/f7b8c40eafef026c58d8bcff80a52063de401f7b) |
| 14:03 | [Train mobile PvP tactics with Lite-verified escapes, weapon swaps, prayers and frozen self-play](https://github.com/notdiogenes/rs-sdk/commit/11840ac8aa357fd9a6e9a89f9f8408c0927e835d) |
| 14:25 | [Constrain maximum safety and train local PvP loadout policies](https://github.com/notdiogenes/rs-sdk/commit/0dbd3ea83f7ce9619e104395761f6d146cf2a40d) |
| 14:53 | [Run private real-time melee rounds against a frozen Lite bot](https://github.com/notdiogenes/rs-sdk/commit/0eaa889d7210ff745a7f22c43f8cc0f8b879078b) |
| 15:22 | [Stream prebuilt PvP data over SSH and scope arena Lite maps](https://github.com/notdiogenes/rs-sdk/commit/ddd17cdef97c516d1e40225a1249529e41f22e7d) |
| 15:37 | [Train and verify offline safety-100 PvP policies with a visible whip response](https://github.com/notdiogenes/rs-sdk/commit/3ecefc2567441fa86c8a97008c18c3799fe15400) |
| 15:51 | [Train safety 0 and 50 melee challengers and verify BIS gains in paired PvP simulations](https://github.com/notdiogenes/rs-sdk/commit/1bf19bc69a0821064b1a0a9520815208ce734e3d) |
| 16:00 | [Promote trained melee policies for all arena loadouts and verify Lite replays](https://github.com/notdiogenes/rs-sdk/commit/fbc38ee2ea5b0e146c2d3df4bada7a479b7218b7) |
| 16:18 | [Train resumable tick-level melee league and measure pre-exit dagger KOs](https://github.com/notdiogenes/rs-sdk/commit/6a948675affb6313039a29f03c809fdebffb97a5) |
| 16:34 | [Host the private tick PvP arena from Fleet Desk with a fresh BIS guest](https://github.com/notdiogenes/rs-sdk/commit/7521cd3406489a35736f2ac3f82e0741f92e2721) |
| 16:41 | [Trim the Fleet arena using Castle Wars engine optimizations](https://github.com/notdiogenes/rs-sdk/commit/3ff9c1ecce638376c5c53a4eaa36fa6cad1380a1) |
| 16:58 | [Add tribrid combat, paired style evaluation and playable BIS gear to Fleet Desk](https://github.com/notdiogenes/rs-sdk/commit/60d5bf777cfba7fb1ceaf556a1f6a6d9e92ed836) |
| 17:13 | [Train local tribrid action values and prayer forecasts with self-play](https://github.com/notdiogenes/rs-sdk/commit/8e041f07a3695e8633d55a438fa78fc39b4d8f9d) |
| 17:42 | [Add level 7 and KO-only rounds, train and replay Entangle tactics](https://github.com/notdiogenes/rs-sdk/commit/9f58d9db02a5a861e48da21c21402c7e331dd4c1) |
| 17:55 | [Learn Entangle timing from paired pressure rollouts and align first-login poison timers](https://github.com/notdiogenes/rs-sdk/commit/0f5bf71d8812a7775aae4b355a2d7fef6e3467bb) |
| 18:10 | [Move deep arena to level 30 and replicate safety 50 comparisons by rule set](https://github.com/notdiogenes/rs-sdk/commit/01a60b8a54b90fade455f96691b4d888c318aaaf) |
| 18:28 | [Train level 30 post-Entangle pursuit and compare early-retreat and standard fights](https://github.com/notdiogenes/rs-sdk/commit/37cdee922d10fd7c315050926b8fb19fbca0f2c1) |
| 18:42 | [Evaluate normal level 30 pursuit and chart PvP training history](https://github.com/notdiogenes/rs-sdk/commit/aa8681e0a0ecddf9cb7d3164b9cdccaac44c093a) |
| 19:12 | [Train level 30 walk-under timing and benchmark return-click delays](https://github.com/notdiogenes/rs-sdk/commit/d99b4239ed963ae6d04720f67622716b41ee23be) |
| 19:23 | [Train adaptive walking under and independently evaluate fixed late step-outs](https://github.com/notdiogenes/rs-sdk/commit/8546ebaa1d8d5c7e0b8dd8edef51282ea5bcec27) |
| 19:36 | [Train five opponent forecasts, test combat decisions and chart PvP milestones](https://github.com/notdiogenes/rs-sdk/commit/fd10fce385068836f6ab1a019f8d606351155f3f) |
| 19:48 | [Isolate five forecast decisions and reproduce the safety 50 escape regression](https://github.com/notdiogenes/rs-sdk/commit/2eafddeaa9ec30b087f63bebe3f43ced3cb197d8) |
| 19:57 | [Retest safety 50 escape interventions on 1,536 independent seeds](https://github.com/notdiogenes/rs-sdk/commit/6c9534de6af485d636c7fb0244f36f481034f675) |
| 20:18 | [Train early pursuit and retreat interception at safety 50](https://github.com/notdiogenes/rs-sdk/commit/332e771412923798292849a621d1e1ff9313366a) |
| 21:11 | [Measure combat rolls and compare matched PvP interception options at safety 50](https://github.com/notdiogenes/rs-sdk/commit/1fba9d26ae262ead7fa51e39457ad4f08b3ef713) |
| 21:36 | [Test prayer-switch Entangle recovery and delayed casting at safety 50](https://github.com/notdiogenes/rs-sdk/commit/44c3ae23bc204eee1fcc694d66b1c1dc4b570dee) |
| 22:00 | [Train post-freeze PvP timing with Entangle recovery at safety 50](https://github.com/notdiogenes/rs-sdk/commit/e29337490a6e4dcd503ed84ab8e5919b207d9246) |
| 22:27 | [Train first-return PvP pressure against low-HP and retreating targets](https://github.com/notdiogenes/rs-sdk/commit/e3ccac6d47096ff6f6118c8982cf6d02b8a1f911) |
| 22:54 | [Train one-attack walk-under timing at safety 50](https://github.com/notdiogenes/rs-sdk/commit/cb6e57983535a63da09d94e75d88c5e4e3beb933) |
| 28 Dec | [Combat style and walk-under](STYLE.md) |

## Source counts

| Checkpoint | Fights | Wins | Survived | Reference | Wins | Survived |
| --- | ---: | ---: | ---: | --- | ---: | ---: |
| [Eating](report.json) | 1,536 | 754 | 754 | Script | 763 | 763 |
| [Mobile G1](mobile-validation.json) | 432 | 181 | 394 | Validation | — | — |
| [Mobile G2](mobile-validation.json) | 432 | 177 | 402 | Validation | — | — |
| [Mobile test](mobile-report.json) | 2,304 | 898 | 2,154 | Script | 767 | 1978 |
| [Loadouts G1](league-model.json) | 1,296 | 434 | 1,175 | Validation | — | — |
| [Loadouts G2](league-model.json) | 1,296 | 375 | 1,223 | Validation | — | — |
| [Loadouts test](league-report.json) | 3,456 | 1,062 | 3,142 | Script | 1095 | 2961 |
| [Guard · 100](guard-report.json) | 2,304 | 648 | 2,304 | Incumbent | 458 | 2304 |
| [Cover · 100](cover-report.json) | 2,880 | 762 | 2,880 | Incumbent | 539 | 2880 |
| [Tempo · 0 / 50](tempo-report.json) | 7,680 | 3,419 | 6,898 | Incumbent | 2839 | 6430 |
| [Balance · 50](balance-report.json) | 3,840 | 1,449 | 3,768 | Incumbent | 1382 | 3768 |
| [Start](tick-history.json) | 2,016 | 251 | 1,831 | Start | — | — |
| [Generation 1](tick-history.json) | 2,016 | 254 | 1,838 | Start | 251 | 1831 |
| [Generation 2](tick-history.json) | 2,016 | 251 | 1,838 | Start | 251 | 1831 |
| [Generation 3](tick-history.json) | 2,016 | 257 | 1,859 | Start | 251 | 1831 |
| [Generation 4](tick-history.json) | 2,016 | 274 | 1,865 | Start | 251 | 1831 |
| [Tick G4 test](tick-report.json) | 8,064 | 995 | 7,376 | Melee arena | 746 | 6813 |
| [Style search](tri-validation.json) | 768 | 93 | 703 | Initial rules | 94 | 707 |
| [Style retest](tri-gate.json) | 1,536 | 168 | 1,376 | Initial rules | 194 | 1429 |
| [Style release](tri-report.json) | 1,536 | 194 | 1,421 | Melee | 62 | 1320 |
| [Q model G1](tri-rl-model.json) | 768 | 162 | 714 | Q G1 validation | — | — |
| [Q model G2](tri-rl-model.json) | 768 | 151 | 723 | Q G1 validation | 162 | 714 |
| [Q model G3](tri-rl-model.json) | 768 | 161 | 720 | Q G1 validation | 162 | 714 |
| [Q model G4](tri-rl-model.json) | 768 | 180 | 728 | Q G1 validation | 162 | 714 |
| [Prayer forecast](tri-rl-first.json) | 2,304 | 549 | 2,208 | Tribrid arena | 380 | 2096 |
| [Sequence forecast](tri-rl-report.json) | 2,304 | 511 | 2,191 | Tribrid arena | 415 | 2110 |
| [Field G1](field-training.json) | 288 | 122 | 208 | In training | — | — |
| [Field G2](field-training.json) | 288 | 115 | 203 | In training | — | — |
| [Field test](field-evaluation.json) | 288 | 88 | 185 | Q policy | 124 | 219 |
| [Entangle](freeze-test.json) | 576 | 217 | 416 | Pressure | 258 | 458 |
| [Selective cast](freeze-final.json) | 576 | 206 | 404 | Pressure | 204 | 403 |
| [Repeat · 50](safety50-results.json) | 1,536 | 611 | 1,176 | Pressure | 619 | 1175 |
| [G1 · dagger](pursuit-training.json) | 196 | 76 | 145 | Original | 77 | 145 |
| [G1 · darts](pursuit-training.json) | 196 | 73 | 142 | Original | 77 | 145 |
| [G1 · flames](pursuit-training.json) | 196 | 73 | 142 | Original | 77 | 145 |
| [G2 · dagger](pursuit-training.json) | 231 | 138 | 185 | Original | 139 | 188 |
| [G2 · darts](pursuit-training.json) | 231 | 137 | 188 | Original | 139 | 188 |
| [G2 · flames](pursuit-training.json) | 231 | 131 | 180 | Original | 139 | 188 |
| [General pursuit](pursuit-results.json) | 2,304 | 930 | 1,663 | Selective | 930 | 1659 |
| [Early retreat](runner-results.json) | 1,152 | 74 | 1,061 | Same cast | 58 | 1060 |
| [Normal retreat](runner-normal.json) | 13,824 | 5,516 | 9,943 | Selective | 5513 | 9944 |
| [Walk G1](walk-training.json) | 588 | 370 | 503 | Selective | 336 | 484 |
| [Walk G2](walk-training.json) | 840 | 540 | 714 | Selective | 516 | 708 |
| [Delay 0 ticks](walk-results.json) | 4,608 | 1,820 | 3,312 | Selective | 1826 | 3316 |
| [Delay 1 tick](walk-results.json) | 4,608 | 1,826 | 3,316 | Selective | 1826 | 3316 |
| [Delay 2 ticks](walk-results.json) | 4,608 | 1,829 | 3,321 | Selective | 1826 | 3316 |
| [Delay 3 ticks](walk-results.json) | 4,608 | 1,831 | 3,318 | Selective | 1826 | 3316 |
| [Break off or hold](adaptive-training.json) | 1,523 | 990 | 1,355 | Fixed late | 959 | 1345 |
| [Prior walk](adaptive-results.json) | 18,432 | 7,451 | 13,451 | Pressure | 7452 | 13432 |
| [Fixed late](adaptive-results.json) | 18,432 | 7,461 | 13,454 | Pressure | 7452 | 13432 |
| [Adaptive](adaptive-results.json) | 18,432 | 7,455 | 13,464 | Pressure | 7452 | 13432 |
| [Five forecasts](opponent-results.json) | 2,304 | 948 | 1,702 | Adaptive | 957 | 1693 |
| [Style selection](isolation.json) | 1,440 | 615 | 1,061 | Adaptive | 604 | 1053 |
| [Earlier meals](isolation.json) | 1,440 | 608 | 1,062 | Adaptive | 604 | 1053 |
| [Protect melee](isolation.json) | 1,440 | 563 | 1,036 | Adaptive | 604 | 1053 |
| [Early Entangle](isolation.json) | 1,440 | 603 | 1,049 | Adaptive | 604 | 1053 |
| [Dagger timing](isolation.json) | 1,440 | 604 | 1,053 | Adaptive | 604 | 1053 |
| [All five](isolation.json) | 1,440 | 630 | 1,096 | Adaptive | 604 | 1053 |
| [Style selection](isolation.json) | 768 | 148 | 661 | Adaptive | 159 | 679 |
| [Earlier meals](isolation.json) | 768 | 158 | 673 | Adaptive | 159 | 679 |
| [Protect melee](isolation.json) | 768 | 146 | 658 | Adaptive | 159 | 679 |
| [Early Entangle](isolation.json) | 768 | 159 | 678 | Adaptive | 159 | 679 |
| [Dagger timing](isolation.json) | 768 | 159 | 679 | Adaptive | 159 | 679 |
| [All five](isolation.json) | 768 | 137 | 670 | Adaptive | 159 | 679 |
| [Style + protect off](isolation.json) | 768 | 157 | 672 | All five | 137 | 670 |
| [Adaptive walking](escape-confirmation.json) | 3,072 | 597 | 2,658 | All five | 563 | 2623 |
| [Style + protect off](escape-confirmation.json) | 3,072 | 598 | 2,657 | All five | 563 | 2623 |
| [Adaptive walking](intercept-results.json) | 3,072 | 592 | 2,635 | Reference | — | — |
| [Reduced · prev](intercept-results.json) | 3,072 | 575 | 2,640 | Adaptive | 592 | 2635 |
| [All five · best](intercept-results.json) | 3,072 | 607 | 2,668 | Adaptive | 592 | 2635 |
| [Early pursuit](intercept-results.json) | 3,072 | 574 | 2,650 | Adaptive | 592 | 2635 |
| [Adaptive walking · best](intercept-signal-results.json) | 3,072 | 606 | 2,672 | Reference | — | — |
| [Reduced](intercept-signal-results.json) | 3,072 | 614 | 2,658 | Adaptive | 606 | 2672 |
| [All five](intercept-signal-results.json) | 3,072 | 598 | 2,670 | Adaptive | 606 | 2672 |
| [Early pursuit · prev](intercept-signal-results.json) | 3,072 | 578 | 2,673 | Adaptive | 606 | 2672 |
| [Retreat signals](intercept-signal-results.json) | 3,072 | 602 | 2,671 | Adaptive | 606 | 2672 |
| [Adaptive walking](matched-results.json) | 3,072 | 563 | 2,646 | Reference | — | — |
| [Reduced](matched-results.json) | 3,072 | 569 | 2,664 | Adaptive | 563 | 2646 |
| [All five · best](matched-results.json) | 3,072 | 613 | 2,625 | Adaptive | 563 | 2646 |
| [Early pursuit · prev](matched-results.json) | 3,072 | 576 | 2,646 | Adaptive | 563 | 2646 |
| [Retreat signals](matched-results.json) | 3,072 | 567 | 2,643 | Adaptive | 563 | 2646 |
| [Continue](matched-results.json) | 565 | 121 | 524 | Reference | — | — |
| [Retreat signals](matched-results.json) | 565 | 125 | 521 | Continue | 121 | 524 |
| [Immediate bind](matched-results.json) | 565 | 121 | 526 | Continue | 121 | 524 |
| [Chase](matched-results.json) | 565 | 120 | 516 | Continue | 121 | 524 |
| [Pure chase](matched-results.json) | 565 | 116 | 516 | Continue | 121 | 524 |
| [Retry after 1 tick](matched-results.json) | 565 | 118 | 519 | Continue | 121 | 524 |
| [Retry after 2 ticks](matched-results.json) | 565 | 123 | 524 | Continue | 121 | 524 |
| [Adaptive walking](queue-results.json) | 3,072 | 642 | 2,649 | Reference | — | — |
| [Reduced · best](queue-results.json) | 3,072 | 649 | 2,673 | Adaptive | 642 | 2649 |
| [All five](queue-results.json) | 3,072 | 596 | 2,638 | Adaptive | 642 | 2649 |
| [Early pursuit · prev](queue-results.json) | 3,072 | 623 | 2,655 | Adaptive | 642 | 2649 |
| [Retreat signals](queue-results.json) | 3,072 | 652 | 2,653 | Adaptive | 642 | 2649 |
| [Current queue](queue-results.json) | 3,072 | 652 | 2,653 | Reference | — | — |
| [Retry after prayer](queue-results.json) | 3,072 | 649 | 2,646 | Current | 652 | 2653 |
| [Delay first cast](queue-results.json) | 3,072 | 644 | 2,654 | Current | 652 | 2653 |
| [Current queue](queue-results.json) | 596 | 162 | 557 | Reference | — | — |
| [Retry after prayer](queue-results.json) | 596 | 166 | 558 | Current | 162 | 557 |
| [Delay first cast](queue-results.json) | 596 | 172 | 563 | Current | 162 | 557 |
| [Adaptive walking](postfreeze-results.json) | 3,072 | 571 | 2,649 | Reference | — | — |
| [Reduced](postfreeze-results.json) | 3,072 | 575 | 2,642 | Adaptive | 571 | 2649 |
| [All five](postfreeze-results.json) | 3,072 | 563 | 2,667 | Adaptive | 571 | 2649 |
| [Early pursuit](postfreeze-results.json) | 3,072 | 564 | 2,639 | Adaptive | 571 | 2649 |
| [Retreat signals · best](postfreeze-results.json) | 3,072 | 570 | 2,660 | Adaptive | 571 | 2649 |
| [Recovery · prev](postfreeze-results.json) | 3,072 | 575 | 2,652 | Adaptive | 571 | 2649 |
| [Post-freeze RL](postfreeze-results.json) | 3,072 | 575 | 2,652 | Adaptive | 571 | 2649 |
| [Adaptive walking · best](release-results.json) | 3,072 | 590 | 2,667 | Reference | — | — |
| [Reduced](release-results.json) | 3,072 | 571 | 2,673 | Adaptive | 590 | 2667 |
| [All five](release-results.json) | 3,072 | 588 | 2,640 | Adaptive | 590 | 2667 |
| [Early pursuit](release-results.json) | 3,072 | 584 | 2,640 | Adaptive | 590 | 2667 |
| [Retreat signals](release-results.json) | 3,072 | 584 | 2,665 | Adaptive | 590 | 2667 |
| [Recovery](release-results.json) | 3,072 | 595 | 2,657 | Adaptive | 590 | 2667 |
| [Post-freeze · prev](release-results.json) | 3,072 | 595 | 2,657 | Adaptive | 590 | 2667 |
| [Press or return](release-results.json) | 3,072 | 595 | 2,654 | Adaptive | 590 | 2667 |
| [Return as before](release-results.json) | 524 | 135 | 466 | Reference | — | — |
| [Always press](release-results.json) | 524 | 129 | 471 | Return | 135 | 466 |
| [Learned choice](release-results.json) | 524 | 135 | 463 | Return | 135 | 466 |
| [Adaptive walking](strike-results.json) | 3,072 | 564 | 2,652 | Reference | — | — |
| [Reduced](strike-results.json) | 3,072 | 580 | 2,643 | Adaptive | 564 | 2652 |
| [All five](strike-results.json) | 3,072 | 571 | 2,637 | Adaptive | 564 | 2652 |
| [Early pursuit · best](strike-results.json) | 3,072 | 615 | 2,638 | Adaptive | 564 | 2652 |
| [Retreat signals](strike-results.json) | 3,072 | 568 | 2,646 | Adaptive | 564 | 2652 |
| [Recovery](strike-results.json) | 3,072 | 552 | 2,646 | Adaptive | 564 | 2652 |
| [Post-freeze](strike-results.json) | 3,072 | 552 | 2,646 | Adaptive | 564 | 2652 |
| [Press or return · prev](strike-results.json) | 3,072 | 553 | 2,646 | Adaptive | 564 | 2652 |
| [One attack](strike-results.json) | 3,072 | 564 | 2,654 | Adaptive | 564 | 2652 |
| [Press or return](strike-results.json) | 565 | 121 | 512 | Reference | — | — |
| [Always press](strike-results.json) | 565 | 136 | 520 | Previous | 121 | 512 |
| [Two ticks early](strike-results.json) | 565 | 140 | 512 | Previous | 121 | 512 |
| [One tick early](strike-results.json) | 565 | 129 | 511 | Previous | 121 | 512 |
| [At readiness](strike-results.json) | 565 | 134 | 523 | Previous | 121 | 512 |
| [One attack](strike-results.json) | 565 | 132 | 520 | Previous | 121 | 512 |
| [Press or return](strike-retreat.json) | 267 | 87 | 265 | Reference | — | — |
| [Always press](strike-retreat.json) | 267 | 87 | 264 | Previous | 87 | 265 |
| [Two ticks early](strike-retreat.json) | 267 | 51 | 267 | Previous | 87 | 265 |
| [One tick early](strike-retreat.json) | 267 | 53 | 267 | Previous | 87 | 265 |
| [At readiness](strike-retreat.json) | 267 | 53 | 267 | Previous | 87 | 265 |
| [One attack](strike-retreat.json) | 267 | 54 | 267 | Previous | 87 | 265 |
| [Adaptive walking](style-results.json) | 1,536 | 307 | 1,336 | Reference | — | — |
| [Reduced](style-results.json) | 1,536 | 305 | 1,346 | Adaptive | 307 | 1336 |
| [All five](style-results.json) | 1,536 | 298 | 1,317 | Adaptive | 307 | 1336 |
| [Early pursuit](style-results.json) | 1,536 | 304 | 1,330 | Adaptive | 307 | 1336 |
| [Retreat signals](style-results.json) | 1,536 | 315 | 1,338 | Adaptive | 307 | 1336 |
| [Recovery](style-results.json) | 1,536 | 308 | 1,329 | Adaptive | 307 | 1336 |
| [Post-freeze](style-results.json) | 1,536 | 308 | 1,329 | Adaptive | 307 | 1336 |
| [Press or return](style-results.json) | 1,536 | 298 | 1,330 | Adaptive | 307 | 1336 |
| [One attack · prev](style-results.json) | 1,536 | 311 | 1,327 | Adaptive | 307 | 1336 |
| [Whip feint · best](style-results.json) | 1,536 | 528 | 1,463 | Adaptive | 307 | 1336 |
| [One attack](style-confirm.json) | 1,536 | 302 | 1,296 | Reference | — | — |
| [Whip feint](style-confirm.json) | 1,536 | 481 | 1,457 | Previous | 302 | 1296 |
| [One attack](style-patient.json) | 768 | 177 | 690 | Reference | — | — |
| [Whip feint](style-patient.json) | 768 | 222 | 709 | Previous | 177 | 690 |
| [One attack](style-retreat.json) | 1,536 | 292 | 1,364 | Reference | — | — |
| [Whip feint](style-retreat.json) | 1,536 | 454 | 1,471 | Previous | 292 | 1364 |
| [Flames + return](style-results.json) | 310 | 80 | 280 | Stay out | 75 | 276 |
| [Whip + return](style-results.json) | 310 | 83 | 278 | Stay out | 89 | 289 |
| [Darts + return](style-results.json) | 310 | 74 | 282 | Stay out | 65 | 275 |
| [Whip feint + return](style-results.json) | 310 | 94 | 284 | Stay out | 91 | 284 |
| [Flames + return](style-retreat.json) | 277 | 58 | 277 | Stay out | 75 | 277 |
| [Whip + return](style-retreat.json) | 277 | 71 | 277 | Stay out | 83 | 276 |
| [Darts + return](style-retreat.json) | 277 | 44 | 277 | Stay out | 45 | 277 |
| [Whip feint + return](style-retreat.json) | 277 | 79 | 277 | Stay out | 60 | 276 |

## Reading the comparisons

- Mobile and loadout G1 and G2 are validation results for varied opponents and self-play. The mobile counts come from 864 archived validation fights and reproduce all six [saved utility scores](mobile-model.json). [Mobile](MOBILE.md) · [Loadouts](LOADOUTS.md)
- The [tick retrospective](tick_history.py) tests the starting table and four [saved generations](tick-model.json) against seven fixed opponents, three kits, three safeties and two seats on seeds 2352001–2352016. Every version sees identical assignments. The original [G4 release test](TICK.md) used 64 other seeds.
- The two [style searches](TRIBRID.md) compare candidates with the initial rules. The four [Q generations](TRI-RL.md) share one validation set. Forecast tests use their own arena comparisons.
- [Field G1 and G2](FIELD.md) show the tactics selected on training fights. The independent field test follows them. The [two Entangle training generations](freeze-training.json) recorded changes in win and survival counts against pressure, so the chart footer reports those differences. [Freeze study](FREEZE.md) · [Safety 50 replication](SAFETY50.md)
- The [pursuit training rows](pursuit-training.json) cover paired post-impact choices. The [standard and early-retreat panels](PURSUIT.md) and [normal specialist study](RUNNER-NORMAL.md) cover whole fights. Only the early-retreat panel advances the retreat threshold and changes the cast rule.
- [Walking under](WALK.md) shows in-sample choices over four delays per adjacent impact for each generation. Each held-out delay uses the same 384 seeds and both seats. The reference keeps ordinary pressure after Entangle.
- [Adaptive walking](ADAPTIVE.md) compares in-sample follow-up decisions with fixed late timing. The last three rows share 4,608 fresh starts repeated at four delays. The paired estimates resample the 384 seeds.
- [Five forecasts](OPPONENT.md) measures the combined challenger against adaptive walking on the same 2,304 starts. The predictor scores use a separate scale from fight outcomes.
- [Isolated interventions](ISOLATION.md) use a common 120-seed panel plus expanded safety 50 escape coverage. The final follow-up uses the combined policy as its reference and was chosen after inspecting individual results.
- [Safety 50 escape confirmation](CONFIRMATION.md) uses fresh starts with both seats. The two bars compare frozen policies against all five interventions on the same starts.
- [Early pursuit and interception](INTERCEPT.md) compares [early pursuit](intercept-results.json) and [retreat signals](intercept-signal-results.json) with adaptive walking. The last row in each panel is the latest model. Prev marks its predecessor. Best uses wins plus 0.8 times survivals within each panel.
- [Matched interception](MATCHED.md) repeats the frozen models on fresh seeds. The final group includes only first offers under retreat signals. The actions are experimental controls.
- [Queued Entangle](QUEUE.md) compares five unchanged models, then two casting variants of retreat signals. The last group forces the same initial bind intent at each first signal. Only the frozen models enter the model ranking.
- [Post-freeze damage](POSTFREEZE.md) keeps the original retreat-signals policy as a control. The previous and latest rows both retry Entangle after prayer. Best uses the full-panel safety score. The learner trains on 24-tick damage differential.
- [Press or return](RELEASE.md) retains recovery and the previous impact choice. The last three rows are restricted to actual opportunities to return underneath. Always press is a paired control. The early-retreat diagnostic is separate.
- [One attack](STRIKE.md) compares nine models on the ordinary panel. Its two timing comparisons show eligible first covers and confirmed retreat orders separately.
- [Combat style](STYLE.md) ranks ten models on 768 seeds. A separate repeat compares two models on another 768 seeds. Both stress panels stand alone. Within each weapon pair the black markers show staying out from the same first cover.

## Reproduce

With the [benchmark setup](README.md), run the following commands from the repository root. Rendering needs Matplotlib. The tick replay uses a fresh output directory.

```sh
python3 control/bench/pvp/tick_history.py /tmp/rs-tick-history
cmp /tmp/rs-tick-history/tick-history.json control/bench/pvp/tick-history.json
python3 control/bench/pvp/history.py
```
