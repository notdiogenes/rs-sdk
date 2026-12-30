#!/usr/bin/env bash
# Run from repository root with a new output directory.
set -euo pipefail
dir=control/bench/knights/leg2
work=${1:?provide a new output directory}
mkdir "$work"
search() {
    local arm=$1
    mkdir -p "$work"/{next,long,endure,scarce}/"$arm"
    bun "$dir/search.ts" "$arm" "$work/next/$arm" 290410
    bun "$dir/search.ts" "$arm" "$work/long/$arm" 920704 "$work/next/$arm"
}
finish() {
    local arm=$1
    bun "$dir/endurance.ts" "$arm" "$work/native/$arm/final.json" "$work/endure/$arm"
    bun "$dir/endurance.ts" "$arm" "$work/endure/$arm/final.json" "$work/scarce/$arm" scarce
}
parallel_search() {
    local arm pid
    local -a pids=()
    for arm in independent collective assisted; do
        "$1" "$arm" &
        pids+=("$!")
    done
    for pid in "${pids[@]}"; do wait "$pid"; done
}
parallel_search search
PYTHONPATH="$dir" python3 - "$work" <<'PY'
import sys
from pathlib import Path
from evaluate import assess
from train import ARMS
for arm in ARMS:
    d=Path(sys.argv[1])/'next'/arm
    assess(d/'screen',arm,(810028,8,950),d/'start.json')
PY
python3 "$dir/continue.py" "$work/long" "$work/native"
parallel_search finish
python3 "$dir/evaluate.py" "$work/scarce" "$work/ref2"
python3 "$dir/report.py" "$work"
