# Merlin’s Crystal · Preparation

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#local-preparation-replays) · [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json)

**Required checkpoint**. Bring food, a usable loadout, bread, tinderbox, insect repellent and an empty bucket while preserving journal 0. [Fixture coverage](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/suite.json)

## Gate result

**0/10 fresh passes.** The archive contains two passing diagnostic replays and four failed replays across earlier candidates. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json) · [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#local-preparation-replays)

## Test outcomes from diagnostic replays

| Test | Case | Result | Observation | Verified reload | Elapsed | Candidate · fixture seed | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [Clean](../test-reports/clean.md) | `clean` | Failed replay | Lite attachment did not produce advancing game ticks | — | — | `e42ff24` · `277383163542664` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json#L330) |
| [Clean](../test-reports/clean.md) | `clean` | Replay pass | Stocked-bank preparation reloaded with the prepared loadout. | Journal 0 at `(2807, 3441, 0)` | — | `af6d8a4` · `277383163542664` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json#L37) |
| [Clean](../test-reports/clean.md) | `focused supply and reload` | Replay pass | The focused supply replay reached the handoff and reloaded with journal 0. | Journal 0 at `(2651, 3315, 0)` | — | `af6d8a4` · `277383163542664` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json#L207) |
| [I02](../test-reports/I02.md) | `i02-prepare` | Failed replay | Unexpected controller exit 1. The log recorded 46 pickup failures. | — | — | `3d10f6a` · `218842368782695` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json#L264) |
| [I02](../test-reports/I02.md) | `i02-prepare` | Failed replay | Unexpected controller exit 1 | — | — | `3f71fe7` · `218842368782695` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json#L295) |
| [I02](../test-reports/I02.md) | `i02-prepare` | Failed replay | Lite attachment did not produce advancing game ticks. The archive also records a separate reload of the saved checkpoint. | — | — | `e42ff24` · `218842368782695` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json#L99) |

## Failure analysis and follow-up

- One early empty-bank replay recorded 46 iron mace pickup failures. Another stopped when the fixed-transition route search reached its budget. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json) · [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#local-preparation-replays)
- The empty-bank replay reached the supply handoff, then the Lite client timed out during reload. An independent reload of that checkpoint verified the equipped iron mace, the supplies, and journal stage 0. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json) · [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#local-preparation-replays)
- The updated runner passed the focused supply and reload replay. Its receipt records zero fresh passes. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json) · [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#local-preparation-replays)

## Coverage awaiting evidence

Applicable tests awaiting recorded outcomes are `H01`, `H02`, `T01`, `I01`, `A01`, `R01`, `R02`, `C01`, `Q01`. [information not in sources] [Fixture coverage](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/suite.json)

A dash in the reload or elapsed column indicates [information not in sources].
