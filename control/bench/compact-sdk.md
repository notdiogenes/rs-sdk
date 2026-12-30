# Incremental player and chat delivery

## Local replay on December 30, 2026

Run `bash control/bench/compact-sdk.sh` from a Linux checkout with Git history for
`9f64d5c67bc3bf683ba4e0c2390b97a5ef043698`, Rust and Bun. The run below used
Rust 1.90.0 and Bun 1.3.14. Both release readers use identical compact native
frames from the [crowded square fixture](../../server/lite-rust/src/crowd_test.rs).

| Nearby players | Mean SDK patch bytes before → after | Median CPU ms per 14 accounts before → after | CPU reduction |
| --- | ---: | ---: | ---: |
| 33 | 12,071 → 1,267 | 1.220 → 0.666 | 45% |
| 84 | 22,228 → 3,077 | 2.126 → 1.431 | 33% |

For each population, both versions matched the complete Rust state on each
of 150 ticks at the adapter and SDK receiver. Byte counts use JSON encoding
of the 149 incremental patches, excluding the initial snapshot. Local delivery
uses structured cloning and a short socket identifier. JSON lengths measure
the patch contents, not actual loopback traffic.

The CPU test includes native JSON parsing, adapter reconstruction, publication,
structured cloning and SDK receiver patch application, including isolation of
the new reader's raw collections. It measures process CPU for 14 sequential
traces divided by 150 ticks. It alternates versions, discards two warmups and
reports the median of seven rounds. It excludes native generation, gateway
I/O, chat history merging, application listeners, the controller and game
scripts. These results do not measure VPS CPU savings.

## Delivery and rollout

The native worker already supplies scalar player edits and a chronological
chat tail. The adapter records each edit against its exact previous array.
A subscriber advertising `compactV1` can receive a chat tail and, with
`rowPatches`, player edits. The existing `partialRows` flag alone only
enables NPC and location edits. Embedded sessions retain the transitions
through local staging. Remote Lite runners negotiate support with the gateway.

A skipped transition falls back to a complete field. A missing or invalid
baseline requests a fresh snapshot. The SDK keeps raw player and chat rows
separate from listener-visible rows so filtering, mutations and coordinate
aliases cannot change the next patch's inputs.

The shared adapter comparison marks the SDK and gateway as changed against
`9f64d5c6`. Keep existing tasks on their running revision until a coordinated
runtime start, then check each running task's revision and host in Fleet Desk.
The planner comparison against `3d5fec12` showed no replacement.
