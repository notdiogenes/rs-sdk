#!/usr/bin/env bash
# Run after staging the planner inputs, before building native executables.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
tree=$(git write-tree)
# Use the same files for compilation and the compatibility fingerprint.
git archive "$tree" -- sdk server/vendor/rsmod-pathfinder server/content/pack/loc.pack \
  ':(glob)server/content/scripts/**/*.loc' control/compile-planner.mjs control/reference-plans.mjs | tar -xf - -C "$scratch"
ln -s "$PWD/node_modules" "$scratch/node_modules"
(
    cd "$scratch"
    bun control/compile-planner.mjs base "$scratch"
    bun control/compile-planner.mjs planner "$scratch"
    bun control/reference-plans.mjs
)
bun control/planner-inputs.ts "$tree" > "$scratch/inputs.sha256"
cp "$scratch/"{components.gz,graph.gz,zones.gz,inputs.sha256} sdk/native-pathfinder/data/
cp "$scratch/sdk/native-pathfinder/expected.json" sdk/native-pathfinder/
