# Clean controls and journal continuity

Each [entry](../adapter.py) starts at the closest checkpoint with 99 base melee and Hitpoints, 43 Prayer and 25 Magic. The [event checks](../effects.py) require ordered effects in one invocation. Check the bank after reload for deposit and end-to-end entries. At the tunnel checkpoint the level counter has already cleared, so the recorded chest event must supply the six flags and 1,012 potential. The bank-to-prepare pair must also restore the next kit.

For `missing-journal` the isolated [probe](../faults.mjs) removes only component 8115 from task observations. The account has completed the quest. The [checker](../faults.py) requires the saved source in the preparation event and the [adapter](../adapter.py) requires the real completion on reload. [Plan tests](../../../../dashboard-plan-runtime.test.ts) exercise the per-account evidence separately. The original reason the live observation lacked this entry is [information not in sources].

These are seeded local diagnostics with zero fresh qualification credit. The [clock rules](../../../../../docs/agents/lockstep.md#choose-the-clock) reserve fresh activity qualification for an unfiltered native campaign. Each [receipt](../recovery-results.json) names the campaign seed, fixture, checksum set, precise observations and saved checkpoint digest. The [checksum index](../recovery-checksums.json) contains the file digests.

| Cohort and fixture | Mode | Seed | Inputs | Seconds | Outcome | Saved checkpoint |
| --- | --- | ---: | --- | ---: | --- | --- |
| `bank--prepare/clean` | lockstep | 6169801126671 | `c1d7c5ae6ad9` | 27.2 | PASS | 1fcd24671369 |
| `tunnels/clean` | lockstep | 6169801126671 | `c1d7c5ae6ad9` | 27.1 | PASS | 27d4b507afbc |
| `bank/clean` | realtime | 6169801126671 | `72d9a60a40e6` | 49.4 | PASS | 873eb2bdde9a |
| `crypts/clean` | lockstep | 6169801126671 | `816fd9d04e0c` | 59.6 | PASS | bc6f6743e1c4 |
| `prepare--crypts/clean` | lockstep | 6169801126671 | `816fd9d04e0c` | 75.0 | PASS | 1a739bbc5b1d |
| `prepare/clean` | lockstep | 6169801126671 | `816fd9d04e0c` | 12.2 | PASS | 34778e1c9978 |
| `bank/clean` | lockstep | 6169801126671 | `816fd9d04e0c` | 28.5 | PASS | 3f7ef98f6395 |
| `tunnels--bank/clean` | lockstep | 6169801126671 | `816fd9d04e0c` | 42.2 | PASS | a66c0c0bb29a |
| `crypts--tunnels/clean` | lockstep | 6169801126671 | `816fd9d04e0c` | 74.2 | PASS | aeba110d772a |
| `end-to-end/clean` | lockstep | 6169801126671 | `816fd9d04e0c` | 162.8 | PASS | b52f094e1d20 |
| `prepare/missing-journal` | lockstep | 6169801126671 | `1375e84b26b6` | 13.7 | PASS | 98da16a4c87a |
| `prepare/missing-journal` | lockstep | 6169801126671 | `acfda2d4ed07` | 11.0 | PASS | 1d477e56346f |

[Trace and failure notes](../recovery.md) · [Run data](../recovery-results.json) · [Test index](README.md)
