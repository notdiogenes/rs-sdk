# Merlin’s Crystal recovery tests

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184) · [Earlier checkpoint and pair campaigns](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/test-reports/README.md)

| Scenario | Report |
| --- | --- |
| C01 | [Death, repeated death and reward credit](C01.md) |
| I02 | [Missing supplies and equipment](I02.md) · [Ranked sources and exchanges](I02.md#remaining-supplies) |

The [ten original diagnostic runs](../stage-reports/death-recovery.md) cover both scenarios. The [bread campaign](I02.md#bread-results) adds 34 distinct cases and an additional stage 5 audit. Its [death run](C01.md#bread-replacement-after-death) also covers both scenarios. Count each launch once.

<!-- merlin-food-gates:start -->

## Food verification

[Campaign evidence](../food-gates.json) · [Local runner](../gates.py#L37-L95) · [Gate rules](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)

| Cohort | Candidate | Gate | Current credit | Evidence |
| --- | --- | --- | ---: | --- |
| [prepare](../stage-reports/prepare.md#food-verification) | `bf19cd0` | Replay · diagnostic | 0 | [7368](../food-gates.json#L199-L242) |
| [prepare](../stage-reports/prepare.md#food-verification) | `f3a791e` | Earlier revision · fail | 0 | [37998283993419](../food-gates.json#L246-L289) |
| [prepare](../stage-reports/prepare.md#food-verification) | `3f2fa39` | Earlier revision · pass | 0 | [77637449586915](../food-gates.json#L293-L335) |
| [prepare](../stage-reports/prepare.md#food-verification) | `cfb3ab0` | Failed | 0 | [172910481077226](../food-gates.json#L549-L592) |
| [prepare](../stage-reports/prepare.md#food-verification) | `cfb3ab0` | Replay · diagnostic | 0 | [172910481077226](../food-gates.json#L596-L625) |
| [prepare](../stage-reports/prepare.md#food-verification) | `cfb3ab0` | Passed | 14 | [149676248874273](../food-gates.json#L629-L671) |
| [start](../stage-reports/start.md#food-verification) | `3f2fa39` | Earlier revision · pass | 0 | [122100796065143](../food-gates.json#L339-L377) |
| [start](../stage-reports/start.md#food-verification) | `cfb3ab0` | Passed | 10 | [95942841940092](../food-gates.json#L675-L713) |
| [board-outbound](../stage-reports/board-outbound.md#food-verification) | `3f2fa39` | Earlier revision · fail | 0 | [194671741534355](../food-gates.json#L381-L421) |
| [board-outbound](../stage-reports/board-outbound.md#food-verification) | `3f2fa39` | Replay · diagnostic | 0 | [194671741534355](../food-gates.json#L425-L454) |
| [board-outbound](../stage-reports/board-outbound.md#food-verification) | `3f2fa39` | Earlier revision · pass | 0 | [187493002596](../food-gates.json#L458-L497) |
| [board-outbound](../stage-reports/board-outbound.md#food-verification) | `cfb3ab0` | Passed | 11 | [132593397230687](../food-gates.json#L717-L756) |
| [prepare--start](../stage-reports/prepare--start.md#food-verification) | `3f2fa39` | Earlier revision · pass | 0 | [82595094282502](../food-gates.json#L501-L545) |
| [prepare--start](../stage-reports/prepare--start.md#food-verification) | `cfb3ab0` | Passed | 16 | [271557893312267](../food-gates.json#L760-L804) |

Each cell counts receipts against planned trials for the latest candidate in that cohort. Diagnostics have their own column. [Campaign records](../food-gates.json)

| Test | Scope | [prepare](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/suite.json#L2119-L2185) | [start](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/suite.json#L2187-L2248) | [prepare--start](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/suite.json#L3712-L3798) | [board-outbound](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/suite.json#L2364-L2430) | Diagnostics |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [clean](clean.md#food-verification) | Clean control | 2/2 | 2/2 | 1/1 | 2/2 | 11/13 |
| [H01](H01.md#food-verification) | Task switch | 1/1 | — | 1/1 | — | 3/4 |
| [H02](H02.md#food-verification) | Late prior-task result | 1/1 | — | 1/1 | — | 2/4 |
| [N01](N01.md#food-verification) | Rejected approach | — | 1/1 | 1/1 | 1/1 | 4/4 |
| [N02](N02.md#food-verification) | Movement with no effect | — | 1/1 | 1/1 | 1/1 | 4/4 |
| [T01](T01.md#food-verification) | Target temporarily unavailable | 1/1 | 1/1 | 1/1 | 1/1 | 7/7 |
| [I01](I01.md#food-verification) | Backpack capacity | 3/3 | — | 3/3 | — | 7/12 |
| [I02](I02.md#food-verification) | Empty bank and backpack | 1/1 | — | 1/1 | — | 5/5 |
| [D01](D01.md#food-verification) | Expired dialogue | — | 1/1 | 1/1 | 1/1 | 4/4 |
| [A01](A01.md#food-verification) | Acknowledgement without effect | 1/1 | 1/1 | 1/1 | 1/1 | 6/7 |
| [R01](R01.md#food-verification) | Delayed receipt | 1/1 | 1/1 | 1/1 | 1/1 | 6/7 |
| [R02](R02.md#food-verification) | Stale state | 1/1 | 1/1 | 1/1 | 1/1 | 6/7 |
| [C01](C01.md#food-verification) | Food reserve and health | 1/1 | — | 1/1 | 1/1 | 6/7 |
| [Q01](Q01.md#food-verification) | Checkpoint stop | 1/1 | 1/1 | 1/1 | 1/1 | 7/7 |

<!-- merlin-food-gates:end -->
