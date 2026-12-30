#!/usr/bin/env bash
# Compare the deployed native collector with the current worktree, without
# touching the checkout, production game cache or any running account.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
baseline=573428217131f02574c702652dba378e7ec3f010
git archive "$baseline" server/lite-rust | tar -x -C "$dir"
old="$dir/server/lite-rust"
current="$PWD/server/lite-rust"
mkdir "$dir/old" "$dir/new"
# Install only the fixture and benchmark in the old checkout. The older
# encoder takes three arguments and has no private player/chat option.
sed '/^fn both_readers/,$d' "$current/src/crowd_test.rs" | sed '$d' > "$old/src/crowd_test.rs"
sed -i 's/scene.row_sources(), true, true/scene.row_sources(), true/' "$old/src/crowd_test.rs"
sed -i '/^pub struct InterfaceDefs/i #[cfg_attr(test, derive(Default))]' "$old/src/state.rs"
printf '\n#[cfg(test)]\n#[path = "crowd_test.rs"]\nmod crowd_test;\n' >> "$old/src/runtime.rs"
for kind in old new; do
    project="$current"
    if [[ "$kind" == old ]]; then project="$old"; fi
    echo "Measuring $kind collector"
    LITE_REPLAY_DIR="$dir/$kind" cargo test --manifest-path "$project/Cargo.toml" --locked --release \
        crowded_square -- --ignored --nocapture
done
bun control/bench/crowd-adapter.ts "$dir/old" "$dir/new"
