## Verifying native SDK state against stock Lite

The projection test feeds identical decoded RS289 packets to the Rust worker's world and character handlers and the stock Bun client's dispatcher. Both publish once after each `PLAYER_INFO` and advance a single client cycle. The test compares every JSON field and array element on every publication. For per-session dialog page IDs it compares token presence, reuse and rotation.

The built-in trace uses synthetic identities and covers player and NPC updates, combat, movement, location and ground-item reachability, inventory, equipment, dialog, shop, bank, and both trade screens. The reference client reads only the prepared members-world assets on disk. Set `RS_SDK_PARITY_CACHE` to the per-version native cache directory containing `crc`, the stock JAG archives, the location index, and the native metadata.

Run this command from `server/lite-rust`.

```sh
RS_SDK_PARITY_CACHE=/path/to/prepared/cache cargo test --locked sdk_projection_matches_stock -- --ignored
```

Use `BUN=/path/to/bun` if Bun is outside the process path. To replay a captured session instead, also set `RS_SDK_PARITY_CAPTURE` to a local JSON file with a top-level `account` for the login identity and a `frames` array of decoded post-login packets. Each frame contains an integer `opcode` and a base64 `body`. Results are computed in memory.

## Fleet Desk pool comparison

The pool canary starts the Fleet Desk client pool and a gateway on Linux, logs disposable accounts into a local game engine, observes at least 40 published ticks per account, and walks one tile through the SDK. The table gives medians of three independent trials per row with a warm cache and a 120 ms engine tick. RSS sums the resident memory of the client pool process and its descendants. The Rust rows include the Bun gateway adapter and the native worker. CPU is the user and system time of that same process tree as a percentage of one core. The separately running game engine and gateway server are outside these measurements.

| Accounts | Client | RSS (MiB) | CPU (% of one core) |
| ---: | --- | ---: | ---: |
| 1 | Bun | 128.1 | 10.1 |
| 1 | Rust with adapter | 83.8 | 2.3 |
| 8 | Bun | 150.4 | 25.5 |
| 8 | Rust with adapter | 94.2 | 14.4 |

To repeat a trial, build the game content and start the local engine on port 8888 as shown in `.github/workflows/ci.yml`. Install the native release with `bash control/install-native-lite.sh`. With port 17780 available, run these commands from the repository root. Each prints a JSON result with the sampled process IDs, CPU counters, RSS, and per-account tick counts.

```sh
export RS_LITE_CACHE_DIR="$(mktemp -d)"
bun server/lite-rust/integration/pool-canary.ts bun 1
bun server/lite-rust/integration/pool-canary.ts rust 1 --template --recovery
bun server/lite-rust/integration/pool-canary.ts bun 8
bun server/lite-rust/integration/pool-canary.ts rust 8 --rollback
```

The recovery check restarts the local gateway and waits for fresh state from every account. The rollback check moves one account to the other client and waits for fresh ticks from its peers. The task check runs the unchanged tutorial and woodcutting scripts and checks for a gain in logs or Woodcutting experience. These operations run after the resource sample.
