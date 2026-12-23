#!/usr/bin/env bash
# Usage: CHROME=/path/to/chromium ./castle/run.sh /path/to/built/server/engine
set -euo pipefail
h=$(cd "$(dirname "$0")" && pwd)
src=$(cd "$1" && pwd)
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
mkdir -p "$scratch/engine/data"
cd "$scratch/engine"
for sub in pack raw config; do cp -R "$src/data/$sub" data/; done
cp -R "$src/view" .
ln -s "$src/../content" ../content
if [[ -f $src/start.ts ]]; then
    cp "$src"/*.js "$src"/start.ts "$src"/bzip2.wasm .
    cp -R "$src/client" .
else
    for sub in src tools public node_modules package.json tsconfig.json; do ln -s "$src/$sub" "$sub"; done
    ln -s "$src/../webclient" ../webclient
    cp "$h/arena.ts" .
fi
cat "$h/trial.ts" "$h/observe.js" >trial.ts
python -u "$h/bench.py" || { tail -40 trial.log; exit 1; }
