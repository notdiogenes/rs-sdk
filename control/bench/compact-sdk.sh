#!/usr/bin/env bash
# Replay the same compact Rust frames against the production and candidate readers.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
git archive 9f64d5c67bc3bf683ba4e0c2390b97a5ef043698 sdk/state-stream.ts server/webclient/src/lite/native-patches.ts | tar -x -C "$dir"
LITE_REPLAY_DIR="$dir" cargo test --manifest-path server/lite-rust/Cargo.toml --locked --release crowded_square -- --ignored
bun control/bench/compact-sdk.ts "$dir"
