# Rust Lite and adapter CPU in crowded scenes

## Observations on December 30, 2026

The VPS process archive (atop, 20-minute averages normalized to two CPUs)
showed these costs for the same Rust and adapter processes while 14 Knight
tasks were running at revision `57342821`. The last window ended before
the recorded Arena fights at 13:40–13:42 Eastern.

| Starting time, Eastern | Rust Lite | Bun adapter | Loopback bytes/s |
| --- | ---: | ---: | ---: |
| 10:40 | 4.30% | 7.27% | 750,525 |
| 11:00 | 5.19% | 7.97% | 926,331 |
| 11:20 | 4.82% | 7.67% | 994,549 |
| 11:40 | 4.98% | 7.68% | 998,445 |
| 12:00 | 4.96% | 7.66% | 1,019,163 |
| 12:20 | 5.66% | 7.94% | 1,110,227 |
| 12:40 | 5.99% | 8.24% | 1,129,436 |
| 13:00 | 5.75% | 8.13% | 1,107,281 |

Loopback includes other local services. The archive has no historical
player counts or function stacks. The two processes accounted for 2.31
percentage points of the rise. Their load fluctuated over the interval.

A later read-only gateway sample at about 13:58 Eastern found 13 usable
one-tick pairs from the Knight runs. The dashboard then listed 14 Knight
tasks and one fishing task. Six pairs had 33 visible players and 24
changed players. Seven had 80–84 visible and 57–80 changed. Serializing
the changed player objects alone yielded 6,751–6,757 characters in the
smaller scenes and 16,226–22,838 in the larger scenes. A separate 15-tick
trace on one Knight run recorded 715 animation changes and 54–64 changed
players per tick. Its 50-message chat array changed on every sampled tick.
These counts describe the subsequent sample. Historical attribution of the
entire increase to crowd size or elapsed uptime remains unverified.

## What the replay isolates

A single animation change used to rebuild the player's name, weapon,
combat and position fields in Rust and serialize the entire row for Bun.
A new chat message rebuilt and sent the whole visible history. Both costs
repeat independently per observing account, even for a stationary character.

The worker now moves rows with identical appearance bytes for the same slot
from the previous snapshot, updates changed fields, and preserves stable
distance ordering. Reused chat entries retain their observation IDs, order
and filter positions. Identity changes and invalidated scenes rebuild rows.
Only a reader opting into `RS_LITE_COMPACT_V1` receives the private edits.
The adapter expands them before SDK publication. A legacy worker can still
send the original frames. No SDK, gateway, checkpoint or planner format
changed. The worker and reader activate with the next runtime restart.

## Local results

Run `bash control/bench/crowd-replay.sh` on Linux with Git history for
`57342821`, Rust (tested with 1.90.0), and Bun (tested with 1.3.14).
The script builds the original collector with only the benchmark fixture
and test constructor added. It compares both collectors on 150 ticks,
one incoming chat message per tick, and deterministic animation, position,
hit and target updates. Fourteen account traces are run sequentially.
Both full Rust snapshots and reconstructed SDK snapshots matched at every
tick for both populations (300 distinct snapshots).

| Median CPU ms per 14-account sweep | Original | Updated | Reduction |
| --- | ---: | ---: | ---: |
| Rust projection and encoding, 33 players | 1.640 | 0.586 | 64% |
| Bun decode and SDK delivery, 33 players | 1.537 | 1.295 | 16% |
| Rust projection and encoding, 84 players | 3.502 | 0.803 | 77% |
| Bun decode and SDK delivery, 84 players | 2.402 | 1.994 | 17% |

The mean native frame fell from 12,070 to 1,339 bytes at 33 players
and from 22,249 to 3,227 at 84 players. Rust timings use seven rounds of
thread CPU. Bun timings use seven alternating rounds after warmup, including
JSON parsing, reconstruction, subscriber publication, structured cloning
and SDK patch application. SDK field isolation remains in place.

The replay excludes packet processing, live scripting, network I/O, NPC
traffic and database work. The percentages above apply to the listed stages.
Total VPS savings require comparable measurements after activation.

## Release checks

34 Rust tests including the stock-client comparisons, 149 Bun runtime and
Lite tests, and 55 progression tests passed. Root and webclient type checks
passed. The local one-account test recovered from gateway restart and
completed the tutorial and template checks. With eight accounts, one
switched to Bun while all seven peers continued. Both runs used the
binary in the [release manifest](../../server/vendor/native-lite/manifest.json).
