# Skill training work in [#216](https://github.com/notdiogenes/rs-sdk/issues/216)

The issue’s first section is the current handoff. See [PR #218](https://github.com/notdiogenes/rs-sdk/pull/218), the [replay instructions](README.md) and the [item and dependency inventory](suite.json). An observed level increase can release a parent step only once the trainer has reached its exit boundary. Quest controllers still own their stage, dialogue and protected inventory.

## Stage and pair status on 2026-12-20

| Checkpoint | Local observation | Repeat and return pairs |
| --- | --- | --- |
| [Prayer](stage-reports/prayer.md) | Banked big bones | prayer → prayer and prayer → return pending |
| [Magic](stage-reports/magic.md) | [Mining, both altars and Wizard fallback](test-reports/I02.md) | magic → magic and magic → return pending |
| [Firemaking](stage-reports/firemaking.md) | Ordinary logs | firemaking → firemaking and firemaking → return pending |
| [Herblore](stage-reports/herblore.md) | Attack potion | herblore → herblore and herblore → return pending |
| [Slayer](stage-reports/slayer.md) | Otherworldly Beings | slayer → slayer and slayer → return pending |
| Return | [Controller checks](../../../tasks/skill-training.test.ts) with a saved coal objective | Full gameplay pending |
| Completion | Pending | No campaign run |

## Remaining limits

- [Herblore](../../../../sdk/training-supplies.ts) can use stored unfinished potions, identify guam and buy eyes of newt. With insufficient stock it still needs guam and a vial of water.
- [Slayer](../../../tasks/training-supplies.ts) needs an enchanted gem and an existing supported assignment. Start Otherworldly Beings in Zanaris. The other registered assignment is Bronze Dragons.
- The [clean controls](test-reports/clean.md) exercised the five level changes. Full qualification of fallback, interruption and pair cases remains open. The replay adapter accepts only the five isolated clean controls. Integration and deployment remain pending.
