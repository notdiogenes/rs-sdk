# clean · Clean control

<!-- merlin-food-gates:start -->

## Food verification

[Local runner](../gates.py#L37-L95)

### [Preparation](../stage-reports/prepare.md#food-verification)

Use a stocked bank to complete the kit. Check the contents before starting the quest. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537)

| Fixture and receipt | Seed | Candidate and result | Elapsed | Observed effect | Handoff ticks | Reload |
| --- | --- | --- | ---: | --- | --- | --- |
| [clean · production-pack](../food-gates.json#L276) | `27771256766368` | `f3a791e` · diagnostic pass | 29.5 s | Free slots 0 → 1 · banked 3 × 1965 | prepare 34 | Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf |
| [clean · bank-only](../food-gates.json#L282) | `182512195872773` | `f3a791e` · diagnostic pass | 33.4 s | Started at (2802, 3441, 0) | prepare 50 | Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf |
| [clean · bank-only](../food-gates.json#L329) | `274377634403338` | `3f2fa39` · diagnostic pass | 31.5 s | Started at (2802, 3441, 0) | prepare 50 | Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf |
| [clean · production-pack](../food-gates.json#L333) | `251903428905892` | `3f2fa39` · diagnostic pass | 25.7 s | Free slots 0 → 1 · banked 3 × 1965 | prepare 32 | Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf |
| [clean · production-pack](../food-gates.json#L580) | `14807944008321` | `cfb3ab0` · trial pass | 29.3 s | Free slots 0 → 1 · banked 3 × 1965 | prepare 35 | Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf |
| [clean · bank-only](../food-gates.json#L585) | `21828106097053` | `cfb3ab0` · trial pass | 33.6 s | Started at (2802, 3441, 0) | prepare 50 | Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf |
| [clean · bank-only](../food-gates.json#L667) | `32449280431546` | `cfb3ab0` · fresh pass | 32.4 s | Started at (2802, 3441, 0) | prepare 50 | Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf |
| [clean · production-pack](../food-gates.json#L671) | `48166601274637` | `cfb3ab0` · fresh pass | 26.3 s | Free slots 0 → 1 · banked 3 × 1965 | prepare 32 | Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf |

No receipt for [bf19cd0 · 121077864581757](../food-gates.json#L236), [bf19cd0 · 97011710061050](../food-gates.json#L238).

### [King Arthur’s offer](../stage-reports/start.md#food-verification)

Approach Arthur with the prepared kit. Finish the offer dialogue once and check journal 1. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L2657-L2734)

| Fixture and receipt | Seed | Candidate and result | Elapsed | Observed effect | Handoff ticks | Reload |
| --- | --- | --- | ---: | --- | --- | --- |
| [clean · mapped](../food-gates.json#L368) | `34136185274188` | `3f2fa39` · diagnostic pass | 28.0 s | Started at (2764, 3515, 0) | start 37 | Stage 1 at (2765, 3512, 0), 12 meals, 1 loaf |
| [clean · alternate](../food-gates.json#L370) | `150383412529263` | `3f2fa39` · diagnostic pass | 30.6 s | Started at (2764, 3514, 0) | start 40 | Stage 1 at (2762, 3512, 0), 12 meals, 1 loaf |
| [clean · mapped](../food-gates.json#L704) | `254149800131052` | `cfb3ab0` · fresh pass | 25.0 s | Started at (2764, 3515, 0) | start 35 | Stage 1 at (2764, 3515, 0), 12 meals, 1 loaf |
| [clean · alternate](../food-gates.json#L712) | `232307732625075` | `cfb3ab0` · fresh pass | 26.5 s | Started at (2764, 3514, 0) | start 37 | Stage 1 at (2764, 3515, 0), 12 meals, 1 loaf |

### [Preparation → King Arthur’s offer](../stage-reports/prepare--start.md#food-verification)

Carry the prepared loadout from Catherby through Arthur’s dialogue without restarting or changing the kit. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537) · [Pair](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L3471-L3481)

| Fixture and receipt | Seed | Candidate and result | Elapsed | Observed effect | Handoff ticks | Reload |
| --- | --- | --- | ---: | --- | --- | --- |
| [clean](../food-gates.json#L537) | `128029096348915` | `3f2fa39` · diagnostic pass | 75.4 s | Started at (2802, 3441, 0) | prepare 52 → start 145 | Stage 1 at (2765, 3513, 0), 3 meals, 1 loaf |
| [clean](../food-gates.json#L799) | `196145867269135` | `cfb3ab0` · fresh pass | 69.5 s | Started at (2802, 3441, 0) | prepare 50 → start 143 | Stage 1 at (2766, 3513, 0), 3 meals, 1 loaf |

### [Outbound crate](../stage-reports/board-outbound.md#food-verification)

Board from a mapped approach. Confirm the interior and the saved destination. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L1427-L1533)

| Fixture and receipt | Seed | Candidate and result | Elapsed | Observed effect | Handoff ticks | Reload |
| --- | --- | --- | ---: | --- | --- | --- |
| [clean · mapped](../food-gates.json#L412) | `147960812439101` | `3f2fa39` · diagnostic pass | 23.1 s | Started at (2802, 3441, 0) | board-outbound 23 | Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409 |
| [clean · alternate](../food-gates.json#L417) | `229541212678468` | `3f2fa39` · diagnostic pass | 29.5 s | Started at (2801, 3441, 0) | board-outbound 26 | Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409 |
| [clean · alternate](../food-gates.json#L491) | `88757624911673` | `3f2fa39` · diagnostic pass | 23.5 s | Started at (2801, 3441, 0) | board-outbound 22 | Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409 |
| [clean · mapped](../food-gates.json#L493) | `48434785130980` | `3f2fa39` · diagnostic pass | 20.8 s | Started at (2802, 3441, 0) | board-outbound 21 | Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409 |
| [clean · alternate](../food-gates.json#L750) | `201615818099758` | `cfb3ab0` · fresh pass | 24.1 s | Started at (2801, 3441, 0) | board-outbound 23 | Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409 |
| [clean · mapped](../food-gates.json#L752) | `52538516079401` | `cfb3ab0` · fresh pass | 24.7 s | Started at (2802, 3441, 0) | board-outbound 24 | Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409 |

<!-- merlin-food-gates:end -->
